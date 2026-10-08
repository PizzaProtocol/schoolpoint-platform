"""Checkbox detector — Phase 8. Independent detector for square checkboxes.

Supports both vector (page.get_drawings) and raster (OpenCV) detection,
then fuses results via simple IoU dedup.

This detector does NOT modify semantics of HORIZONTAL_LINE / INLINE_BLANK etc.
It produces candidateType="CHECKBOX" with sources=["CHECKBOX"].
"""

from __future__ import annotations

import logging
import math
import os
from typing import Any

import fitz  # PyMuPDF
import cv2
import numpy as np

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.services.pdf_renderer import render_pdf_pages_to_grayscale
from app.text.coords import pdf_top_left_bbox_to_canonical

logger = logging.getLogger(__name__)


def _normalize_block_size(value: int) -> int:
    block_size = int(value)
    if block_size % 2 == 0:
        block_size += 1
    if block_size < 3:
        block_size = 3
    return block_size


def render_checkbox_debug(
    gray: np.ndarray,
    debug: dict[str, Any],
    scale: float = 1.0,
) -> np.ndarray:
    """Debug visualization overlay for checkbox raster detection.

    Green = kept candidates, red = rejected contour bboxes (with reason in
    debug['rejected_boxes']). Pure visualization helper — never used by the
    production pipeline unless the caller explicitly renders it.
    """
    try:
        canvas = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    except Exception:
        return gray
    try:
        for box in (debug.get("rejected_boxes") or [])[:200]:
            try:
                x, y, w, h = int(box.get("x", 0)), int(box.get("y", 0)), int(box.get("w", 0)), int(box.get("h", 0))
                cv2.rectangle(canvas, (x, y), (x + w, y + h), (0, 0, 255), 1)
            except Exception:
                continue
        for cand in (debug.get("candidates") or [])[:200]:
            try:
                b = cand.get("bbox_px") or {}
                x, y, w, h = int(b.get("x", 0)), int(b.get("y", 0)), int(b.get("w", 0)), int(b.get("h", 0))
                cv2.rectangle(canvas, (x, y), (x + w, y + h), (0, 200, 0), 2)
            except Exception:
                continue
    except Exception:
        pass
    return canvas


def _is_white(color: Any) -> bool:
    if color is None:
        return False
    try:
        vals = list(color) if isinstance(color, (list, tuple)) else [color]
        return all(
            (float(v) >= 0.95 if float(v) <= 1.5 else float(v) >= 250) for v in vals
        )
    except Exception:
        return False


def _rect_iou_pt(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    ix0 = max(ax, bx)
    iy0 = max(ay, by)
    ix1 = min(ax + aw, bx + bw)
    iy1 = min(ay + ah, by + bh)
    iw = max(0.0, ix1 - ix0)
    ih = max(0.0, iy1 - iy0)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


class CheckboxDetector:
    """Independent checkbox detector. Implements FieldDetector protocol."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    # -- Public FieldDetector entry ------------------------------------------------

    def detect(
        self,
        pdf_bytes: bytes,
        raster_allowed_pages: set[int] | None = None,
    ) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        if not cfg.checkbox_enabled:
            return []

        vector_cands: list[PdfFieldCandidate] = []
        raster_cands: list[PdfFieldCandidate] = []

        # Vector path — always try on every page (cheap, returns [] for
        # scanned). Vector primitives are the sanctioned DIGITAL source for
        # CHECKBOX alongside AcroForm, so this path is never gated by page
        # kind.
        try:
            vector_cands = self._detect_vector(pdf_bytes)
        except Exception:
            vector_cands = []

        # Raster path — OpenCV contour analysis. Allowed ONLY on pages whose
        # kind is RASTER or MIXED. On DIGITAL pages text is vector fonts, and
        # glyph cavities (o/u/a) survive binarization as micro-CHECKBOX
        # boxes. Callers pass raster_allowed_pages={RASTER,MIXED pages};
        # None preserves legacy all-pages behavior (unit tests, image branch
        # callers that manage their own gating).
        try:
            raster_cands = self._detect_raster(
                pdf_bytes, raster_allowed_pages=raster_allowed_pages
            )
        except Exception:
            raster_cands = []

        # Merge with simple dedup: if raster and vector overlap heavily, keep higher confidence
        combined = vector_cands + raster_cands
        if not combined:
            return []

        # Dedup checkbox candidates among themselves (IoU >=0.3 => same checkbox)
        # Keep highest confidence, deterministic order page→x→y
        combined_sorted = sorted(combined, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y, -c.confidence))
        kept: list[PdfFieldCandidate] = []
        for cand in combined_sorted:
            rect_a = (cand.rect.x, cand.rect.y, cand.rect.width, cand.rect.height)
            dominated = False
            dominated_idx: int | None = None
            for idx, existing in enumerate(kept):
                if existing.pageIndex != cand.pageIndex:
                    continue
                rect_b = (existing.rect.x, existing.rect.y, existing.rect.width, existing.rect.height)
                iou = _rect_iou_pt(rect_a, rect_b)
                # Also handle near-duplicates with center distance <6pt and size similar
                center_dist = math.hypot(
                    (cand.rect.x + cand.rect.width / 2) - (existing.rect.x + existing.rect.width / 2),
                    (cand.rect.y + cand.rect.height / 2) - (existing.rect.y + existing.rect.height / 2),
                )
                size_diff = abs(cand.rect.width - existing.rect.width) / max(cand.rect.width, existing.rect.width) if max(cand.rect.width, existing.rect.width) > 0 else 1
                is_same = iou >= 0.30 or (center_dist < 6.0 and size_diff < 0.35 and iou > 0.10)
                if is_same:
                    # keep higher confidence
                    if cand.confidence > existing.confidence:
                        dominated_idx = idx
                    dominated = True
                    break
            if dominated:
                if dominated_idx is not None:
                    kept[dominated_idx] = cand
                # else discard lower-confidence duplicate
                continue
            kept.append(cand)

        # Deterministic output
        kept_sorted = sorted(kept, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))
        return kept_sorted

    # -- Vector detection ----------------------------------------------------------

    def _detect_vector(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        candidates: list[PdfFieldCandidate] = []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return []

        try:
            for page_idx in range(len(doc)):
                page = doc[page_idx]
                pw = float(page.rect.width)
                ph = float(page.rect.height)
                try:
                    drawings = page.get_drawings()
                except Exception:
                    continue

                for d_idx, drawing in enumerate(drawings):
                    cand = self._vector_drawing_to_checkbox(
                        drawing, d_idx, page_idx, pw, ph
                    )
                    if cand is not None:
                        candidates.append(cand)
        finally:
            doc.close()
        return candidates

    def _vector_drawing_to_checkbox(
        self,
        drawing: dict[str, Any],
        drawing_index: int,
        page_idx: int,
        page_width: float,
        page_height: float,
    ) -> PdfFieldCandidate | None:
        cfg = self._cfg
        rect = drawing.get("rect")
        if rect is None:
            return None
        try:
            x0 = float(rect.x0)
            y0 = float(rect.y0)
            x1 = float(rect.x1)
            y1 = float(rect.y1)
        except Exception:
            return None

        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
            return None

        raw_w = abs(x1 - x0)
        raw_h = abs(y1 - y0)

        # Handle degenerate line primitives — not checkboxes (checkbox needs area)
        if raw_w == 0 or raw_h == 0:
            return None
        width = raw_w
        height = raw_h

        # Size filter — checkbox is small square
        if width < cfg.checkbox_min_size_pt or width > cfg.checkbox_max_size_pt:
            return None
        if height < cfg.checkbox_min_size_pt or height > cfg.checkbox_max_size_pt:
            return None

        # Aspect ratio
        aspect = width / height if height > 0 else 0
        if aspect < cfg.checkbox_min_aspect_ratio or aspect > cfg.checkbox_max_aspect_ratio:
            return None

        # Stroke width — checkbox border is thin 0.5-3pt, not thick filled cell border
        stroke_width = drawing.get("width")
        try:
            sw = float(stroke_width) if stroke_width is not None else 0.5
        except Exception:
            sw = 0.5
        if not math.isfinite(sw) or sw <= 0:
            sw = 0.5
        # Reject very thick borders that indicate table cells / filled blocks
        if sw > 3.5:
            return None

        # Color / fill checks — checkbox should be stroked (dark border) with empty/light interior
        color = drawing.get("color")
        fill = drawing.get("fill")
        stroke_opacity = drawing.get("stroke_opacity", 1.0)
        fill_opacity = drawing.get("fill_opacity", 1.0)
        try:
            so = float(stroke_opacity) if stroke_opacity is not None else 1.0
            fo = float(fill_opacity) if fill_opacity is not None else 1.0
        except Exception:
            so, fo = 1.0, 1.0

        is_invisible = (not color and not fill)
        if is_invisible:
            return None
        if so < 0.05 and fo < 0.05:
            return None
        # Reject filled interior with strong fill color (table cell)
        # If fill exists and is not white/transparent and fill opacity high, it's a filled rect
        if fill is not None and not _is_white(fill) and fo > 0.1:
            # For small checkbox, fill would be whole area; treat as table/background cell
            # Allow only if drawing is thin stroke rect with no fill — checkbox has no fill
            return None
        # Reject white stroke (invisible)
        if color is not None and _is_white(color) and (fill is None or _is_white(fill)):
            return None

        # Require closed rectangle or rect primitive. PyMuPDF rect drawings have type "re" or items forming rect.
        # Check closePath or rect primitive: for checkbox, path should be closed
        # Drawing dict may have closePath flag; for rects it's typically True. Don't strictly require but boost confidence.
        # If drawing has dashes, likely not checkbox border (dotted line)
        dashes = drawing.get("dashes")
        if dashes not in (None, "", "[]", "0"):
            # If dash pattern non-empty, it's not a solid checkbox border
            try:
                if isinstance(dashes, str) and dashes.strip() not in ("", "[]", "0", "None"):
                    # Could be "[]" for solid — allow
                    if "[" in dashes and "]" in dashes:
                        # parse e.g. "[3 3] 0" => dashed
                        if any(ch.isdigit() and int(ch) != 0 for ch in dashes):
                            # contains dash numbers => dashed
                            return None
                elif isinstance(dashes, (list, tuple)) and len(dashes) > 0:
                    return None
            except Exception:
                pass


        # Convert to canonical via shared utility
        x_top_left = min(x0, x1)
        y_top_left = min(y0, y1)
        try:
            base = pdf_top_left_bbox_to_canonical(x_top_left, y_top_left, x_top_left + width, y_top_left + height, page_height)
            x_canonical = base.x
            y_canonical = base.y
        except Exception:
            return None
        if not all(math.isfinite(v) for v in (x_canonical, y_canonical, width, height)):
            return None
        if width <= 0 or height <= 0:
            return None

        # Confidence: geometry + border traits
        # Aspect near 1.0 is best
        aspect_score = 1.0 - min(1.0, abs(aspect - 1.0) / 0.30)  # 1.0 at 1.0, 0 at 0.7/1.3
        aspect_score = max(0.0, min(1.0, aspect_score))

        # Size ideal 10-20pt
        center_size = 15.0
        size_score = 1.0 - min(1.0, abs((width + height) / 2 - center_size) / 15.0)
        size_score = max(0.0, min(1.0, size_score))

        # Rectangularity heuristic: vector rect is perfect rect, so 1.0
        rectangularity = 1.0

        confidence = 0.75 + 0.15 * aspect_score + 0.10 * size_score
        # Clamp and ensure above min
        confidence = max(cfg.checkbox_min_confidence, min(1.0, confidence))
        # Provide slightly higher for perfect square
        if 0.95 <= aspect <= 1.05:
            confidence = min(1.0, confidence + 0.05)

        try:
            pdf_rect = PdfRect(
                x=round(x_canonical, 2),
                y=round(y_canonical, 2),
                width=round(width, 2),
                height=round(height, 2),
            )
        except Exception:
            return None

        return PdfFieldCandidate(
            pageIndex=page_idx,
            rect=pdf_rect,
            candidateType="CHECKBOX",
            sources=["CHECKBOX"],
            confidence=float(round(confidence, 3)),
            metadata={
                "detector": "checkbox",
                "vector": True,
                "stroke_width": round(sw, 2),
                "aspect_ratio": round(aspect, 3),
                "rectangularity": round(rectangularity, 3),
                "drawing_index": drawing_index,
                "page_width": page_width,
                "page_height": page_height,
            },
        )

    # -- Raster detection ----------------------------------------------------------

    def _detect_raster(
        self,
        pdf_bytes: bytes,
        raster_allowed_pages: set[int] | None = None,
    ) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        candidates: list[PdfFieldCandidate] = []
        scale = cfg.scale

        try:
            pages = list(render_pdf_pages_to_grayscale(pdf_bytes, cfg.dpi))
        except Exception:
            return []

        for page_idx, (gray, page_w_pt, page_h_pt) in enumerate(pages):
            if gray is None or gray.size == 0:
                continue
            if raster_allowed_pages is not None and page_idx not in raster_allowed_pages:
                # DIGITAL page — raster checkbox detection is architecturally
                # forbidden here (vector fonts, glyph-cavity FPs).
                continue
            page_cands = self._raster_page_candidates(
                gray, page_idx, page_w_pt, page_h_pt
            )
            candidates.extend(page_cands)

        return candidates

    def _raster_page_candidates(
        self,
        gray: np.ndarray,
        page_idx: int,
        page_w_pt: float,
        page_h_pt: float,
    ) -> list[PdfFieldCandidate]:
        cands, _debug = self._raster_page_candidates_with_debug(
            gray, page_idx, page_w_pt, page_h_pt
        )
        return cands

    def _raster_page_candidates_with_debug(
        self,
        gray: np.ndarray,
        page_idx: int,
        page_w_pt: float,
        page_h_pt: float,
    ) -> tuple[list[PdfFieldCandidate], dict[str, Any]]:
        """Raster checkbox detection with dual binarization + debug counters.

        Passes (merged at candidate level, never OR of masks):
          1. adaptive Gaussian (block_size/C from config) — textured background;
          2. Otsu brightness threshold (optional) — pale/thin borders on
             uniform background missed by the adaptive pass.

        Morphology is CLOSE-only: it bridges 1–3px border gaps without the
        MORPH_OPEN step that deletes 1px thin borders (see color-edge path
        note: "no MORPH_OPEN — it deletes the 1px thin borders we look for").
        Speckles are removed by the scale-aware contour-area gate instead.

        Hierarchy: outer checkbox contour is a top-level parent with a child
        hole; interior holes (parent != -1) are skipped explicitly so they
        never become separate candidates. Filled areas die on the interior
        density gate. Debug dict records every rejection reason plus bboxes
        for render_checkbox_debug().
        """
        cfg = self._cfg
        scale = cfg.scale
        debug: dict[str, Any] = {
            "passes": [],
            "rejected": {},
            "rejected_boxes": [],
            "candidates": [],
        }

        def _reject(reason: str, x: int = 0, y: int = 0, w: int = 0, h: int = 0) -> None:
            debug["rejected"][reason] = int(debug["rejected"].get(reason, 0)) + 1
            if len(debug["rejected_boxes"]) < 300 and w > 0 and h > 0:
                debug["rejected_boxes"].append(
                    {"x": int(x), "y": int(y), "w": int(w), "h": int(h), "reason": reason}
                )

        if gray is None or getattr(gray, "size", 0) == 0:
            return [], debug

        # Light denoise before thresholding — preserves 1px borders.
        try:
            pre = (
                cv2.GaussianBlur(gray, (3, 3), 0.8)
                if bool(cfg.checkbox_enable_blur)
                else gray
            )
        except Exception:
            pre = gray

        block_size = _normalize_block_size(int(cfg.checkbox_adaptive_block_size))

        binaries: list[tuple[str, Any]] = []
        try:
            binary_adaptive = cv2.adaptiveThreshold(
                pre,
                255,
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY_INV,
                block_size,
                int(cfg.checkbox_adaptive_c),
            )
            binaries.append(("adaptive", binary_adaptive))
        except Exception:
            pass
        # Brightness-threshold fallback for pale/thin borders on uniform bg.
        if bool(cfg.checkbox_enable_otsu_fallback):
            try:
                _, binary_otsu = cv2.threshold(
                    pre, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
                )
                binaries.append(("otsu", binary_otsu))
            except Exception:
                pass

        if not binaries:
            return [], debug

        # Morphological cleanup — CLOSE small gaps in border (1–3px) without
        # bridging text. Deliberately NO OPEN: it erases 1px thin borders.
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))

        border_px = max(1, int(round(cfg.checkbox_border_width_pt * scale)))
        # Keep border_px sensible (at 150dpi, scale 2.083 => 2pt => 4px)
        border_px = min(border_px, 6)

        # Scale-aware speckle gate: hollow border covers ~15%+ of its bbox.
        # At 150dpi, 5pt => ~10px side => ~16px min area (vs old fixed 10px).
        try:
            min_side_px = float(cfg.checkbox_min_size_pt) * float(scale)
            min_contour_area_px = max(10.0, (min_side_px**2) * 0.15)
        except Exception:
            min_contour_area_px = 10.0

        page_cands: list[PdfFieldCandidate] = []
        closed_by_pass: dict[str, Any] = {}

        for pass_name, binary in binaries:
            try:
                closed = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel, iterations=1)
            except Exception:
                closed = binary
            closed_by_pass[pass_name] = closed

            # Find contours with hierarchy — checkbox outer is parent, inner hole is child
            try:
                contours, hierarchy = cv2.findContours(closed, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
            except Exception:
                debug["passes"].append({"name": pass_name, "contours": 0, "kept": 0})
                continue

            if not contours or hierarchy is None:
                debug["passes"].append({"name": pass_name, "contours": 0, "kept": 0})
                continue

            hierarchy = hierarchy[0]  # shape (N, 4): next, prev, child, parent
            kept_in_pass = 0

            for idx, cnt in enumerate(contours):
                parent = int(hierarchy[idx][3]) if idx < len(hierarchy) else -1
                has_child = int(hierarchy[idx][2]) != -1 if idx < len(hierarchy) else False

                # Hierarchy gate: interior holes (children) are never
                # standalone checkboxes — the outer contour owns the box.
                if parent != -1:
                    try:
                        bx, by, bw, bh = cv2.boundingRect(cnt)
                    except Exception:
                        bx, by, bw, bh = 0, 0, 0, 0
                    _reject("hierarchy_child_hole", bx, by, bw, bh)
                    continue

                # Contour area filter (scale-aware): ignore tiny specks
                try:
                    area_cnt = cv2.contourArea(cnt)
                except Exception:
                    area_cnt = 0.0
                if area_cnt < min_contour_area_px:
                    try:
                        bx, by, bw, bh = cv2.boundingRect(cnt)
                    except Exception:
                        bx, by, bw, bh = 0, 0, 0, 0
                    _reject("tiny_area", bx, by, bw, bh)
                    continue

                try:
                    x, y, w, h = cv2.boundingRect(cnt)
                except Exception:
                    _reject("bounding_rect_failed")
                    continue
                # Anti-glyph absolute pixel gate: no CHECKBOX or square field
                # may be smaller than 10px on any axis in the source render.
                # Real checkboxes are physically larger; anything smaller is
                # a letter cavity (o/u/a) or speckle. Applies before any
                # pt-scale logic so it holds at any DPI.
                if w < 10 or h < 10:
                    _reject("tiny_px_absolute", x, y, w, h)
                    continue
                # Convert to pt
                w_pt = w / scale
                h_pt = h / scale
                x_pt = x / scale
                y_pt_top = y / scale

                # Size filter — scale-aware via pt (fits any image scale)
                if w_pt < cfg.checkbox_min_size_pt or w_pt > cfg.checkbox_max_size_pt:
                    _reject("size_width", x, y, w, h)
                    continue
                if h_pt < cfg.checkbox_min_size_pt or h_pt > cfg.checkbox_max_size_pt:
                    _reject("size_height", x, y, w, h)
                    continue

                # Aspect ratio filter — square: width ~= height (1.0 ± tolerance)
                if h == 0:
                    _reject("zero_height", x, y, w, h)
                    continue
                aspect = w / h  # same as w_pt/h_pt
                if aspect < cfg.checkbox_min_aspect_ratio or aspect > cfg.checkbox_max_aspect_ratio:
                    _reject("aspect_ratio", x, y, w, h)
                    continue

                # Rectangularity filter
                bbox_area_px = w * h
                if bbox_area_px <= 0:
                    _reject("empty_bbox", x, y, w, h)
                    continue
                rectangularity = area_cnt / bbox_area_px if bbox_area_px > 0 else 0.0
                # For hollow checkbox, outer area includes hole, so rectangularity close to 1
                # For glyphs like "L", rectangularity lower
                if rectangularity < cfg.checkbox_min_rectangularity:
                    _reject("rectangularity", x, y, w, h)
                    continue

                # Approximate polygon vertices — checkbox should be quadrilateral
                try:
                    peri = cv2.arcLength(cnt, True)
                    approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
                    approx_vertices = len(approx)
                except Exception:
                    approx_vertices = 4
                    peri = 2 * (w + h)

                # Reject very non-rectangular (circle-like approximated with many vertices)
                if approx_vertices > 8:
                    _reject("too_many_vertices", x, y, w, h)
                    continue

                # Small-box glyph gate (<10pt): closed glyph loops (letters
                # o/e/a/0, bullets) pass size/aspect/rectangularity but lack
                # the hollow-quadrilateral signature of a real checkbox.
                # Mirrors the IMAGE-branch rule (_is_image_small_box_fp in
                # app/detectors/image/rules.py: has_child + quad + rect>=0.85)
                # so PDF and IMAGE behave identically; IMAGE double-filtering
                # stays idempotent.
                if min(w_pt, h_pt) < 10.0:
                    if not (
                        has_child
                        and approx_vertices <= 6
                        and rectangularity >= 0.85
                    ):
                        _reject("small_box_glyph", x, y, w, h)
                        continue

                # Closed-border + interior density verification
                # Extract ROI from the current pass binary (closed)
                # Clamp ROI to image bounds
                try:
                    y0 = max(0, y)
                    y1 = min(closed.shape[0], y + h)
                    x0 = max(0, x)
                    x1 = min(closed.shape[1], x + w)
                    if y1 <= y0 or x1 <= x0:
                        _reject("empty_roi", x, y, w, h)
                        continue
                    roi = closed[y0:y1, x0:x1]
                    if roi.size == 0:
                        _reject("empty_roi", x, y, w, h)
                        continue

                    # Border vs interior density
                    # For small roi, border_px may exceed half size — handle
                    inner_available = (w > 2 * border_px and h > 2 * border_px)
                    if inner_available:
                        inner_roi = roi[border_px : h - border_px, border_px : w - border_px]
                        # counts are white pixels (255)
                        total_white = int(np.count_nonzero(roi))
                        inner_white = int(np.count_nonzero(inner_roi))
                        border_white = total_white - inner_white
                        border_area = bbox_area_px - inner_roi.size
                        interior_area = inner_roi.size
                        border_density = (border_white / border_area) if border_area > 0 else 0.0
                        interior_density = (inner_white / interior_area) if interior_area > 0 else 0.0
                    else:
                        # Tiny box — use whole ROI heuristic
                        total_white = int(np.count_nonzero(roi))
                        border_density = total_white / roi.size if roi.size > 0 else 0.0
                        interior_density = 0.0
                except Exception:
                    _reject("roi_failed", x, y, w, h)
                    continue

                # Apply border/interior thresholds.
                # Empty squares pass (strong border, empty interior);
                # filled areas / geometric blocks die on interior density.
                if border_density < cfg.checkbox_min_border_density:
                    _reject("weak_border", x, y, w, h)
                    continue
                if interior_density > cfg.checkbox_max_interior_density:
                    _reject("filled_interior", x, y, w, h)
                    continue

                # Confidence computation: geometry + border + interior + rectangularity
                # Geometry score: aspect closeness to 1.0
                aspect_score = 1.0 - min(1.0, abs(aspect - 1.0) / 0.30)
                aspect_score = max(0.0, min(1.0, aspect_score))

                # Size score: ideal ~12-18pt
                avg_size = (w_pt + h_pt) / 2
                ideal = 14.0
                size_score = 1.0 - min(1.0, abs(avg_size - ideal) / 14.0)
                size_score = max(0.0, min(1.0, size_score))

                geometry_score = 0.6 * aspect_score + 0.4 * size_score

                # Border score: how strong the border is (higher density => higher)
                # Map border_density 0.22..0.6 -> 0..1
                border_score = (border_density - cfg.checkbox_min_border_density) / (0.60 - cfg.checkbox_min_border_density) if border_density >= cfg.checkbox_min_border_density else 0.0
                border_score = max(0.0, min(1.0, border_score))
                # interior score: lower density => higher (inverted)
                interior_score = 1.0 - (interior_density / cfg.checkbox_max_interior_density) if cfg.checkbox_max_interior_density > 0 else 1.0
                interior_score = max(0.0, min(1.0, interior_score))

                rectangularity_score = (rectangularity - cfg.checkbox_min_rectangularity) / (1.0 - cfg.checkbox_min_rectangularity) if rectangularity >= cfg.checkbox_min_rectangularity else 0.0
                rectangularity_score = max(0.0, min(1.0, rectangularity_score))

                # Hierarchy boost: having a child (hole) indicates hollow checkbox, more reliable
                hierarchy_bonus = 0.07 if has_child else 0.0
                # Approx vertices bonus: exactly 4 => best
                approx_bonus = 0.05 if approx_vertices == 4 else (0.02 if approx_vertices in (5, 6) else 0.0)

                confidence = (
                    0.30 * geometry_score
                    + 0.30 * border_score
                    + 0.25 * interior_score
                    + 0.15 * rectangularity_score
                    + hierarchy_bonus
                    + approx_bonus
                )
                confidence = max(0.0, min(1.0, confidence))

                if confidence < cfg.checkbox_min_confidence:
                    _reject("low_confidence", x, y, w, h)
                    continue

                # Convert to canonical PDF rect
                x_canonical = x_pt
                y_canonical = page_h_pt - (y_pt_top + h_pt)

                if not all(math.isfinite(v) for v in (x_canonical, y_canonical, w_pt, h_pt)):
                    _reject("non_finite_rect", x, y, w, h)
                    continue
                if w_pt <= 0 or h_pt <= 0:
                    _reject("non_positive_rect", x, y, w, h)
                    continue

                # Clamp to page (light)
                if x_canonical < 0:
                    x_canonical = 0.0
                if y_canonical < 0:
                    y_canonical = 0.0
                if x_canonical + w_pt > page_w_pt:
                    w_pt = page_w_pt - x_canonical
                if y_canonical + h_pt > page_h_pt:
                    h_pt = page_h_pt - y_canonical
                if w_pt <= 0 or h_pt <= 0:
                    _reject("clamped_empty", x, y, w, h)
                    continue

                try:
                    pdf_rect = PdfRect(
                        x=round(x_canonical, 2),
                        y=round(y_canonical, 2),
                        width=round(w_pt, 2),
                        height=round(h_pt, 2),
                    )
                except Exception:
                    _reject("rect_build_failed", x, y, w, h)
                    continue

                # Hierarchy classification for consumers/debug:
                # HOLLOW = outer contour with child hole (classic empty checkbox);
                # FRAGMENT = no separable hole (e.g., border recovered by CLOSE).
                hollow_class = "HOLLOW" if has_child else "FRAGMENT"
                candidate = PdfFieldCandidate(
                    pageIndex=page_idx,
                    rect=pdf_rect,
                    candidateType="CHECKBOX",
                    sources=["CHECKBOX"],
                    confidence=float(round(confidence, 3)),
                    metadata={
                        "detector": "checkbox",
                        "vector": False,
                        "aspect_ratio": round(float(aspect), 3),
                        "border_density": round(float(border_density), 3),
                        "interior_density": round(float(interior_density), 3),
                        "rectangularity": round(float(rectangularity), 3),
                        "approx_vertices": int(approx_vertices),
                        "has_child": bool(has_child),
                        "hollow_class": hollow_class,
                        "binarization": pass_name,
                        "contour_area": round(float(area_cnt), 1),
                        "bbox_w_pt": round(float(w_pt), 2),
                        "bbox_h_pt": round(float(h_pt), 2),
                    },
                )
                page_cands.append(candidate)
                debug["candidates"].append(
                    {
                        "bbox_px": {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
                        "confidence": float(round(confidence, 3)),
                        "pass": pass_name,
                        "hollow": hollow_class,
                    }
                )
                kept_in_pass += 1

            debug["passes"].append(
                {"name": pass_name, "contours": int(len(contours)), "kept": int(kept_in_pass)}
            )

        # Filled-area veto via the Otsu brightness pass (hierarchy analysis).
        # A large filled square renders as a hollow-looking ring under the
        # adaptive threshold (block-local mean), but stays solid under Otsu.
        # Any kept candidate whose deep interior is solid on the Otsu map is
        # a filled area, not an empty checkbox. True hollow boxes (and
        # checked boxes with a tick) have an empty Otsu interior and survive.
        # Veto requires positive solidity evidence — objects Otsu cannot see
        # at all (e.g., very pale borders) are never vetoed.
        otsu_closed = closed_by_pass.get("otsu")
        if otsu_closed is not None and len(page_cands) > 0:
            survivors: list[PdfFieldCandidate] = []
            try:
                oh, ow = otsu_closed.shape[:2]
            except Exception:
                oh, ow = 0, 0
            for cand in page_cands:
                try:
                    cx_px = int(round(cand.rect.x * scale))
                    cw_px = int(round(cand.rect.width * scale))
                    ch_px = int(round(cand.rect.height * scale))
                    cy_top_px = int(round((page_h_pt - cand.rect.y - cand.rect.height) * scale))
                    x0 = max(0, cx_px)
                    y0 = max(0, cy_top_px)
                    x1 = min(ow, cx_px + cw_px)
                    y1 = min(oh, cy_top_px + ch_px)
                    vetoed = False
                    if x1 > x0 and y1 > y0 and (x1 - x0) > 2 * border_px and (y1 - y0) > 2 * border_px:
                        roi = otsu_closed[y0:y1, x0:x1]
                        inner = roi[border_px : (y1 - y0) - border_px, border_px : (x1 - x0) - border_px]
                        if inner.size > 0:
                            solid_ratio = float(np.count_nonzero(inner)) / float(inner.size)
                            if solid_ratio > 0.50:
                                vetoed = True
                    if vetoed:
                        _reject("filled_veto_otsu", x0, y0, x1 - x0, y1 - y0)
                        continue
                    survivors.append(cand)
                except Exception:
                    survivors.append(cand)
            page_cands = survivors

        # Cross-pass deduplication: same physical box found by both passes
        # merges here (IoU > 0.25 keeps higher confidence). Also covers the
        # outer+inner duplicate case. Deterministic page→x→y output.
        if len(page_cands) > 1:
            page_cands_sorted = sorted(page_cands, key=lambda c: (-c.confidence, c.rect.x, c.rect.y))
            filtered: list[PdfFieldCandidate] = []
            for cand in page_cands_sorted:
                rect_a = (cand.rect.x, cand.rect.y, cand.rect.width, cand.rect.height)
                keep = True
                for existing in filtered:
                    rect_b = (existing.rect.x, existing.rect.y, existing.rect.width, existing.rect.height)
                    iou = _rect_iou_pt(rect_a, rect_b)
                    if iou > 0.25:
                        keep = False
                        break
                if keep:
                    filtered.append(cand)
            # Return sorted page→x→y for determinism
            page_cands = sorted(filtered, key=lambda c: (c.rect.x, c.rect.y))

        # Keep debug candidates in sync with merged output for visualization.
        try:
            merged_boxes: list[dict[str, Any]] = []
            for cand in page_cands:
                # Recover px bbox from pt via scale for overlay purposes.
                merged_boxes.append(
                    {
                        "bbox_px": {
                            "x": int(round(cand.rect.x * scale)),
                            "y": int(round((page_h_pt - cand.rect.y - cand.rect.height) * scale)),
                            "w": int(round(cand.rect.width * scale)),
                            "h": int(round(cand.rect.height * scale)),
                        },
                        "confidence": float(cand.confidence),
                        "pass": str((cand.metadata or {}).get("binarization", "")),
                        "hollow": str((cand.metadata or {}).get("hollow_class", "")),
                    }
                )
            debug["candidates"] = merged_boxes
        except Exception:
            pass
        debug["merged_count"] = int(len(page_cands))

        if bool(getattr(cfg, "checkbox_debug", False)) or os.environ.get("SCHOOLPOINT_CHECKBOX_DEBUG") == "1":
            try:
                logger.debug(
                    "checkbox raster page=%d passes=%s rejected=%s kept=%d",
                    page_idx,
                    debug.get("passes"),
                    debug.get("rejected"),
                    len(page_cands),
                )
            except Exception:
                pass

        return page_cands, debug

