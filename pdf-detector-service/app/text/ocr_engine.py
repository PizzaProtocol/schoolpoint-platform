"""OCR engine boundary — Phase 4.1.

Extracted from app/detectors/ocr/ocr_detector.py to isolate
image → OcrWord[] from field heuristics.

Design:
  - OcrWord is the only DTO crossing the boundary (text,bbox,confidence)
  - OcrEngine Protocol: recognize(image, language) -> list[OcrWord]
  - No PDF coordinates, no PhotoTransform, no CandidateFusion
  - bbox is top-left image pixels [x0,y0,x1,y1], documented
"""
from __future__ import annotations

import math
import threading
from typing import Any, Protocol, TypedDict, runtime_checkable


class OcrWord(TypedDict):
    text: str
    bbox: list[float]  # [x0, y0, x1, y1] top-left image pixels
    confidence: float


@runtime_checkable
class OcrEngine(Protocol):
    """Minimal OCR contract: image + language → words.

    Implementations must not know about fields, candidates, PDF coords,
    or photo transforms. They receive a prepared np.ndarray (BGR/RGB)
    and return validated OcrWord list in image pixel space.
    """

    def recognize(self, image: Any, language: str) -> list[OcrWord]:  # Any = np.ndarray to avoid hard numpy dep in Protocol
        ...


class StubOcrEngine:
    """Graceful fallback — no model, always empty, no dependency."""

    def recognize(self, image: Any, language: str) -> list[OcrWord]:  # noqa: ARG002
        return []


def _validate_word(raw: dict[str, Any]) -> OcrWord | None:
    """Normalize single OCR word, return None if malformed."""
    try:
        text = raw.get("text", "")
        if not isinstance(text, str):
            text = str(text)
        text = text.strip()
        # Allow empty text? Skip empty for adapter level (field layer will filter)
        # But keep at least non-empty for meaningful bbox
        if not text:
            return None
        bbox = raw.get("bbox")
        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
            return None
        x0, y0, x1, y1 = (float(v) for v in bbox)
        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
            return None
        if x0 > x1:
            x0, x1 = x1, x0
        if y0 > y1:
            y0, y1 = y1, y0
        if not (x1 > x0 and y1 > y0):
            return None
        # Clamp to reasonable finite
        if x1 - x0 <= 0 or y1 - y0 <= 0:
            return None
        conf = raw.get("confidence", 0.9)
        try:
            conf_f = float(conf)
        except Exception:
            conf_f = 0.9
        if not math.isfinite(conf_f):
            conf_f = 0.9
        conf_f = max(0.0, min(1.0, conf_f))
        return OcrWord(text=text, bbox=[x0, y0, x1, y1], confidence=conf_f)
    except Exception:
        return None


def validate_words(words: list[dict[str, Any]]) -> list[OcrWord]:
    """Public helper: filter and normalize raw OCR output."""
    out: list[OcrWord] = []
    for w in words:
        if not isinstance(w, dict):
            continue
        v = _validate_word(w)
        if v is not None:
            out.append(v)
    return out


# Factory — lazy, global immutable model, request-local result
_engine_singleton: OcrEngine | None = None
_engine_lock = threading.Lock()


def get_ocr_engine() -> OcrEngine:
    """Return global immutable OCR engine (RapidOCR if available, else Stub).

    Model is loaded lazily on first call, not at import. Subsequent calls
    reuse the same instance. Request-local results are not stored globally.
    Thread-safe singleton creation.
    """
    global _engine_singleton
    if _engine_singleton is not None:
        return _engine_singleton
    with _engine_lock:
        if _engine_singleton is not None:
            return _engine_singleton
        # Probe rapidocr availability without importing heavy module at top level
        try:
            import importlib.util

            if importlib.util.find_spec("rapidocr_onnxruntime") is None:
                raise ImportError("rapidocr_onnxruntime not installed")
            from app.text.rapid_ocr import RapidOcrAdapter  # local import after probe

            _engine_singleton = RapidOcrAdapter()
        except Exception:
            _engine_singleton = StubOcrEngine()
        return _engine_singleton


def reset_ocr_engine() -> None:
    """Test helper: clear singleton to force re-creation."""
    global _engine_singleton
    _engine_singleton = None
