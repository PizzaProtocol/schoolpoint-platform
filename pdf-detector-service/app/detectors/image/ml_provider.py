"""ML IMAGE candidate provider — ONNX Runtime inference (Stage 1: shadow).

Pipeline:
    ImagePage (det-size RGB or grayscale)
      -> letterbox resize to input_size x input_size (aspect preserved)
      -> [0,1] NCHW float32 tensor (YOLO-style; NO mean/std normalization)
      -> ONNX Runtime (CPUExecutionProvider) -> raw outputs
      -> generic detection-output parser ([N,6] / batched / boxes+scores+labels)
      -> class-id mapping {0: CHECKBOX, 1: TEXT_FIELD}
      -> confidence filter (ML confidence NEVER mixed with OpenCV scores)
      -> inverse letterbox transform -> det pixels (top-left)
      -> det points (bottom-left origin, original IMAGE pixel units via engine)

PREPROCESSING CONTRACT (must match the exported model card):
    input:  RGB, input_size x input_size, NCHW, float32, [0,1],
            letterboxed with constant pad 114, no normalization.
    output: one of the supported detection layouts (see _parse_outputs).
Training export (MMDetection/mmdeploy, Stage 2) must conform to this contract;
a mismatch yields zero candidates (safe) and is visible in benchmark metrics.

Coordinate system: candidates are returned in detection-page points
(bottom-left origin) — the same space as the OpenCV provider. The engine
maps them to original IMAGE pixels; no second coordinate system is created.

Failure policy: unavailable model / failed load / malformed output all yield
[] (never raise). Diagnostics in stats explain why.
"""
from __future__ import annotations

import logging
import math
import os
import time
from typing import Any

import numpy as np

from app.adapters.image_page import ImagePage
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.image.base import ImageFieldCandidate
from app.detectors.image.ml_config import MLDetectorConfig
from app.schemas.detection import PdfRect

logger = logging.getLogger(__name__)

# Letterbox pad constant (YOLO convention; documented in the contract above).
_LETTERBOX_PAD_VALUE = 114

# Hard cap so a broken model cannot flood the pipeline.
_MAX_DETECTIONS = 500


def letterbox_resize(img_rgb: np.ndarray, size: int) -> tuple[np.ndarray, float, float, float]:
    """Letterbox an RGB image to size x size.

    Returns (padded, scale, pad_x, pad_y) where model coords map back via
        x_orig = (x_model - pad_x) / scale.
    Uses cv2 lazily so unit tests of pure parsing logic stay light.
    """
    import cv2

    h, w = img_rgb.shape[:2]
    if h <= 0 or w <= 0:
        raise ValueError("empty image")
    scale = size / max(h, w)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    resized = cv2.resize(img_rgb, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((size, size, 3), _LETTERBOX_PAD_VALUE, dtype=np.uint8)
    canvas[0:new_h, 0:new_w] = resized
    pad_x, pad_y = 0.0, 0.0  # top-left placement: no centering offset
    return canvas, scale, pad_x, pad_y


def _as_2d(arr: Any) -> np.ndarray | None:
    try:
        a = np.asarray(arr)
    except Exception:
        return None
    if a.ndim == 3 and a.shape[0] == 1:
        a = a[0]
    if a.ndim != 2:
        return None
    return a


def parse_detection_outputs(
    outputs: Any,
    min_confidence: float,
    class_map: dict[int, str],
    max_detections: int = _MAX_DETECTIONS,
) -> list[tuple[float, float, float, float, float, str]]:
    """Parse generic detection ONNX outputs to model-space boxes.

    Supported layouts (float coordinates in model-input pixels):
      A. single (N,6): x1,y1,x2,y2,score,class_id  (also batched (1,N,6))
      B. single (N,5) + separate (N,) labels: x1,y1,x2,y2,score
      C. triple: boxes (N,4), scores (N,), labels (N,)

    Returns [(x1,y1,x2,y2,score,class_name)] filtered by confidence and
    finite coordinates. Unknown class ids are skipped. Malformed input -> [].
    """
    dets: list[tuple[float, float, float, float, float, str]] = []
    try:
        outs = list(outputs) if isinstance(outputs, (list, tuple)) else [outputs]
        arrays = [np.asarray(o) for o in outs]
    except Exception:
        return []

    boxes: np.ndarray | None = None
    scores: np.ndarray | None = None
    labels: np.ndarray | None = None

    # Layout A: single (N,6)
    for a in arrays:
        b = _as_2d(a)
        if b is not None and b.shape[1] == 6 and b.shape[0] <= max_detections * 4:
            try:
                for row in b[:max_detections]:
                    x1, y1, x2, y2, s, c = (float(v) for v in row)
                    if not all(math.isfinite(v) for v in (x1, y1, x2, y2, s)):
                        continue
                    if s < min_confidence:
                        continue
                    name = class_map.get(int(c))
                    if name is None:
                        continue
                    dets.append((x1, y1, x2, y2, s, name))
                return dets
            except Exception:
                return []
    # Layout B: single (N,5) + (N,) labels
    arr5 = None
    for a in arrays:
        b = _as_2d(a)
        if b is not None and b.shape[1] == 5:
            arr5 = b
            break
    if arr5 is not None:
        for a in arrays:
            if a is arr5:
                continue
            try:
                flat = np.asarray(a).reshape(-1)
                if flat.shape[0] == arr5.shape[0]:
                    labels = flat
                    break
            except Exception:
                continue
        if labels is not None:
            try:
                for row, lab in zip(arr5[:max_detections], labels[:max_detections]):
                    x1, y1, x2, y2, s = (float(v) for v in row)
                    if not all(math.isfinite(v) for v in (x1, y1, x2, y2, s)):
                        continue
                    if s < min_confidence:
                        continue
                    name = class_map.get(int(lab))
                    if name is None:
                        continue
                    dets.append((x1, y1, x2, y2, s, name))
                return dets
            except Exception:
                return []
        return []
    # Layout C: boxes (N,4) + scores (N,) + labels (N,)
    box_arr = score_arr = label_arr = None
    for a in arrays:
        b = _as_2d(a)
        if b is not None and b.shape[1] == 4 and box_arr is None:
            box_arr = b
    for a in arrays:
        try:
            flat = np.asarray(a).reshape(-1)
        except Exception:
            continue
        if box_arr is not None and flat.shape[0] == box_arr.shape[0]:
            if score_arr is None:
                try:
                    score_arr = flat.astype(float)
                    continue
                except Exception:
                    pass
            if label_arr is None:
                label_arr = flat
    if box_arr is not None and score_arr is not None and label_arr is not None:
        try:
            n = min(box_arr.shape[0], max_detections)
            for i in range(n):
                x1, y1, x2, y2 = (float(v) for v in box_arr[i])
                s = float(score_arr[i])
                if not all(math.isfinite(v) for v in (x1, y1, x2, y2, s)):
                    continue
                if s < min_confidence:
                    continue
                name = class_map.get(int(label_arr[i]))
                if name is None:
                    continue
                dets.append((x1, y1, x2, y2, s, name))
            return dets
        except Exception:
            return []
    return []


def map_model_box_to_det_pt(
    x1: float, y1: float, x2: float, y2: float,
    scale: float, pad_x: float, pad_y: float,
    det_w: int, det_h: int, detector_scale: float,
    page_w_pt: float, page_h_pt: float,
) -> tuple[float, float, float, float] | None:
    """Inverse letterbox + det-px(top-left) -> det-pt(bottom-left).

    Returns (x_pt, y_pt, w_pt, h_pt) clamped to the page, or None when the
    box has no overlap with the detection image / is degenerate.
    """
    try:
        if not all(math.isfinite(v) for v in (x1, y1, x2, y2)):
            return None
        if scale <= 0 or detector_scale <= 0:
            return None
        # Model coords -> det pixels (top-left origin)
        px1 = (x1 - pad_x) / scale
        py1 = (y1 - pad_y) / scale
        px2 = (x2 - pad_x) / scale
        py2 = (y2 - pad_y) / scale
        if px2 <= px1 or py2 <= py1:
            return None
        # Clamp to det image
        px1 = max(0.0, min(px1, det_w))
        py1 = max(0.0, min(py1, det_h))
        px2 = max(0.0, min(px2, det_w))
        py2 = max(0.0, min(py2, det_h))
        if px2 <= px1 or py2 <= py1:
            return None
        # Det px (top-left) -> det pt (bottom-left)
        x_pt = px1 / detector_scale
        w_pt = (px2 - px1) / detector_scale
        h_pt = (py2 - py1) / detector_scale
        y_pt = page_h_pt - (py2 / detector_scale)
        # Clamp to page
        x_pt = max(0.0, min(x_pt, page_w_pt))
        y_pt = max(0.0, min(y_pt, page_h_pt))
        w_pt = max(0.0, min(w_pt, page_w_pt - x_pt))
        h_pt = max(0.0, min(h_pt, page_h_pt - y_pt))
        if w_pt <= 0 or h_pt <= 0:
            return None
        return (x_pt, y_pt, w_pt, h_pt)
    except Exception:
        return None


class MLImageFieldDetector:
    """ONNX Runtime IMAGE provider. Implements ImageFieldDetector protocol."""

    provider_id: str = "ml"

    # Session cache keyed by absolute model path (load once per process).
    _sessions: dict[str, Any] = {}
    _load_ms: dict[str, float] = {}

    def __init__(self, cfg: DetectorConfig | None = None, ml_cfg: MLDetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        self.ml_cfg = ml_cfg or MLDetectorConfig.from_env()

    # ------------------------------------------------------------------
    @property
    def available(self) -> bool:
        """Model file configured + present. (onnxruntime checked at load.)"""
        p = self.ml_cfg.model_path
        return bool(p) and os.path.isfile(p)

    def _get_session(self) -> Any:
        key = os.path.abspath(str(self.ml_cfg.model_path))
        if key in MLImageFieldDetector._sessions:
            return MLImageFieldDetector._sessions[key]
        try:
            import onnxruntime as ort
        except Exception as e:
            raise RuntimeError(f"onnxruntime import failed: {e}") from e
        t0 = time.monotonic()
        try:
            sess = ort.InferenceSession(key, providers=["CPUExecutionProvider"])
        except Exception as e:
            raise RuntimeError(f"ONNX model load failed ({key}): {e}") from e
        MLImageFieldDetector._sessions[key] = sess
        MLImageFieldDetector._load_ms[key] = (time.monotonic() - t0) * 1000.0
        return sess

    # ------------------------------------------------------------------
    # Protocol
    # ------------------------------------------------------------------
    def detect(self, page: ImagePage) -> list[ImageFieldCandidate]:
        try:
            cands, _stats = self.detect_with_diagnostics(page)
            return cands
        except Exception as e:
            logger.debug("ml provider failed page %d: %s", page.page_index, e)
            return []

    def detect_with_diagnostics(
        self, page: ImagePage
    ) -> tuple[list[ImageFieldCandidate], dict[str, Any]]:
        stats: dict[str, Any] = {
            "ml_available": self.available,
            "ml_model": self.ml_cfg.model_path,
            "ml_input_size": self.ml_cfg.input_size,
            "ml_inference_ms": None,
            "ml_raw": 0,
            "ml_kept": 0,
            "ml_error": None,
        }
        if not self.ml_cfg.active or not self.available:
            return [], stats
        try:
            return self._run(page, stats)
        except Exception as e:
            logger.debug("ml inference failed page %d: %s", page.page_index, e)
            stats["ml_error"] = f"{type(e).__name__}: {e}"[:300]
            return [], stats

    # ------------------------------------------------------------------
    def _run(
        self, page: ImagePage, stats: dict[str, Any]
    ) -> tuple[list[ImageFieldCandidate], dict[str, Any]]:
        import cv2  # noqa: F401  (used by letterbox_resize)

        size = self.ml_cfg.input_size
        color = getattr(page, "color_det", None)
        if color is not None and getattr(color, "ndim", 0) == 3 and color.shape[2] == 3:
            rgb = color if color.dtype == np.uint8 else color.astype(np.uint8)
            # color_det shares det geometry; guard shape drift defensively
            if rgb.shape[1] != page.det_width or rgb.shape[0] != page.det_height:
                rgb = cv2.resize(rgb, (page.det_width, page.det_height), interpolation=cv2.INTER_LINEAR)
        else:
            gray = page.image
            if gray is None or getattr(gray, "size", 0) == 0:
                return [], stats
            g = gray if gray.dtype == np.uint8 else gray.astype(np.uint8)
            rgb = np.stack([g, g, g], axis=-1)

        t_pre = time.monotonic()
        canvas, scale, pad_x, pad_y = letterbox_resize(rgb, size)
        tensor = (canvas.astype(np.float32) / 255.0).transpose(2, 0, 1)[None, ...]
        stats["ml_preprocess_ms"] = round((time.monotonic() - t_pre) * 1000.0, 2)

        sess = self._get_session()
        input_name = sess.get_inputs()[0].name
        t_inf = time.monotonic()
        outputs = sess.run(None, {input_name: tensor})
        stats["ml_inference_ms"] = round((time.monotonic() - t_inf) * 1000.0, 2)

        dets = parse_detection_outputs(outputs, self.ml_cfg.min_confidence, self.ml_cfg.class_map)
        stats["ml_raw"] = len(dets)

        out: list[ImageFieldCandidate] = []
        for x1, y1, x2, y2, score, cls in dets:
            mapped = map_model_box_to_det_pt(
                x1, y1, x2, y2, scale, pad_x, pad_y,
                page.det_width, page.det_height, page.detector_scale,
                page.page_width_pt, page.page_height_pt,
            )
            if mapped is None:
                continue
            x_pt, y_pt, w_pt, h_pt = mapped
            try:
                rect = PdfRect(x=round(x_pt, 2), y=round(y_pt, 2), width=round(w_pt, 2), height=round(h_pt, 2))
            except Exception:
                continue
            out.append(
                PdfFieldCandidate(
                    pageIndex=page.page_index,
                    rect=rect,
                    candidateType=cls,
                    sources=["ML"],
                    confidence=float(max(0.0, min(1.0, score))),
                    metadata={
                        "detector": "ml",
                        "ml_class": cls,
                        "ml_model_box": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                    },
                )
            )
        # Deterministic order: page -> confidence desc -> x -> y
        out.sort(key=lambda c: (c.pageIndex, -c.confidence, c.rect.x, c.rect.y))
        stats["ml_kept"] = len(out)
        return out, stats
