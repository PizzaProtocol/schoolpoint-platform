"""RapidOCR adapter — Phase 4.1.

Extracted from app/detectors/ocr/ocr_detector.py _default_ocr_engine() RapidOcrAdapter.

Boundaries:
  - Input: np.ndarray image (BGR/RGB, top-left), language str (ru/en, ignored by RapidOCR multi-lang model)
  - Output: list[OcrWord] with bbox [x0,y0,x1,y1] top-left image pixels, confidence 0-1, validated
  - No PDF coords, no PhotoTransform, no field heuristics
  - Lazy model load: RapidOCR() not at import, only on first recognize()
  - Thread-safe via optional lock (added if concurrency test shows race)
"""
from __future__ import annotations

import threading
from typing import Any

from app.text.ocr_engine import OcrWord, validate_words as _validate_words


class RapidOcrAdapter:
    """Adapter over rapidocr_onnxruntime.RapidOCR.

    Model is global immutable, loaded lazily. recognize() is request-local.
    """

    def __init__(self) -> None:
        self._engine: Any | None = None
        self._lock = threading.Lock()
        self._load_lock = threading.Lock()
        self._failed = False

    def _ensure_engine(self) -> Any | None:
        if self._engine is not None:
            return self._engine
        if self._failed:
            return None
        with self._load_lock:
            if self._engine is not None:
                return self._engine
            if self._failed:
                return None
            try:
                from rapidocr_onnxruntime import RapidOCR  # type: ignore

                # RapidOCR loads models lazily on first __call__, but constructor also may load
                # We keep it lazy: actual model weights loaded on first recognize()
                self._engine = RapidOCR()
                return self._engine
            except Exception:
                self._failed = True
                return None
        return self._engine

    def recognize(self, image: Any, language: str) -> list[OcrWord]:  # noqa: ARG002
        # language is accepted for Protocol compat, RapidOCR multi-lang ignores it
        engine = self._ensure_engine()
        if engine is None:
            return []
        # Basic image validation
        try:
            import numpy as np

            if image is None:
                return []
            # Ensure numpy array
            if not isinstance(image, np.ndarray):
                return []
            if image.size == 0:
                return []
            if image.ndim not in (2, 3):
                return []
            # Thread-safety: protect engine call if needed
            # We use lock for engine invocation only, not for validation
            # If concurrency test proves thread-safe, lock can be removed/kept minimal
            with self._lock:
                result, _ = engine(image)
        except Exception:
            return []
        if not result:
            return []
        raw: list[dict[str, Any]] = []
        for line in result:
            if not line or len(line) < 2:
                continue
            bbox, text = line[0], line[1]
            conf = line[2] if len(line) > 2 else 0.9
            try:
                xs = [float(p[0]) for p in bbox]
                ys = [float(p[1]) for p in bbox]
                raw.append(
                    {
                        "text": text,
                        "bbox": [min(xs), min(ys), max(xs), max(ys)],
                        "confidence": float(conf) if isinstance(conf, (int, float)) else 0.9,
                    }
                )
            except Exception:
                continue
        # Validate
        validated = _validate_words(raw)
        return validated
