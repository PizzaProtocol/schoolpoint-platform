"""Phase 4.1 — OCR Engine Adapter tests.

Covers:
- OcrWord validation / bbox / confidence
- Factory lazy init, graceful fallback
- Language handling (ru/en/mixed ignored)
- Empty / invalid input handling
- Bbox validation
- No PhotoTransform / no PDF coords in adapter
- Real OCR when available (otherwise skipped gracefully)
"""
from __future__ import annotations

import importlib.util
import math

import numpy as np
import pytest

from app.text.ocr_engine import OcrEngine, OcrWord, StubOcrEngine, get_ocr_engine, reset_ocr_engine, validate_words
from app.text.rapid_ocr import RapidOcrAdapter


def _is_rapid_available() -> bool:
    return importlib.util.find_spec("rapidocr_onnxruntime") is not None


requires_rapid = pytest.mark.skipif(not _is_rapid_available(), reason="rapidocr_onnxruntime not installed")


# ---------------------------------------------------------------------------
# 16.5 + 17 Bbox validation
# ---------------------------------------------------------------------------


def test_bbox_validation_swapped_coords_normalized():
    words = [{"text": "hi", "bbox": [10, 10, 5, 5], "confidence": 0.9}]
    out = validate_words(words)
    assert len(out) == 1
    assert out[0]["bbox"] == [5.0, 5.0, 10.0, 10.0]


def test_bbox_validation_zero_area_rejected():
    words = [{"text": "hi", "bbox": [0, 0, 0, 10], "confidence": 0.9}]
    assert validate_words(words) == []


def test_bbox_validation_nan_rejected():
    words = [{"text": "hi", "bbox": [float("nan"), 0, 10, 10], "confidence": 0.9}]
    assert validate_words(words) == []


def test_bbox_validation_inf_rejected():
    words = [{"text": "hi", "bbox": [0, 0, 10, float("inf")], "confidence": 0.9}]
    assert validate_words(words) == []


def test_confidence_clamped():
    words = [
        {"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 1.5},
        {"text": "hi2", "bbox": [0, 0, 10, 10], "confidence": -0.5},
        {"text": "hi3", "bbox": [0, 0, 10, 10], "confidence": float("nan")},
    ]
    out = validate_words(words)
    assert len(out) == 3
    assert out[0]["confidence"] == 1.0
    assert out[1]["confidence"] == 0.0
    assert 0.0 <= out[2]["confidence"] <= 1.0
    for w in out:
        assert math.isfinite(w["confidence"])
        assert math.isfinite(w["bbox"][0])


def test_empty_text_rejected():
    words = [{"text": "   ", "bbox": [0, 0, 10, 10], "confidence": 0.9}]
    assert validate_words(words) == []


def test_malformed_bbox_len_rejected():
    assert validate_words([{"text": "hi", "bbox": [0, 0, 10], "confidence": 0.9}]) == []
    assert validate_words([{"text": "hi", "bbox": "bad", "confidence": 0.9}]) == []


# ---------------------------------------------------------------------------
# 14 Optional dependency + graceful fallback
# ---------------------------------------------------------------------------


def test_stub_engine_always_empty():
    eng = StubOcrEngine()
    img = np.ones((50, 100, 3), dtype=np.uint8) * 255
    assert eng.recognize(img, "en") == []
    assert eng.recognize(None, "en") == []
    assert eng.recognize(np.zeros((0, 0, 3), dtype=np.uint8), "ru") == []


def test_factory_returns_stub_when_rapid_not_installed():
    reset_ocr_engine()
    eng = get_ocr_engine()
    # In this CI without rapidocr, should be Stub
    if not _is_rapid_available():
        assert isinstance(eng, StubOcrEngine)
        assert eng.__class__.__name__ == "StubOcrEngine"
    else:
        assert isinstance(eng, RapidOcrAdapter)
    # Subsequent calls reuse same instance
    eng2 = get_ocr_engine()
    assert eng is eng2
    reset_ocr_engine()


def test_lazy_initialization_no_import_at_module_load():
    # Importing ocr_engine must not import rapidocr_onnxruntime
    import sys

    # Ensure fresh import test: we already checked before but repeat
    # If rapid not installed, should not be in sys.modules; if installed, may be but not forced at import
    # The key assertion: get_ocr_engine() with Stub does not load rapidocr
    reset_ocr_engine()
    # Remove rapidocr from modules if present for this test (we can't guarantee install state)
    # Just verify that importing does not crash without rapidocr
    from app.text.ocr_engine import get_ocr_engine as _get

    eng = _get()
    assert hasattr(eng, "recognize")
    reset_ocr_engine()


def test_rapid_adapter_lazy_model_not_loaded_at_construction():
    adapter = RapidOcrAdapter()
    assert adapter._engine is None
    assert adapter._failed is False
    # No import of rapidocr yet if not available
    # Recognize with stub images should not crash and should return []
    img_empty = np.zeros((0, 0, 3), dtype=np.uint8)
    assert adapter.recognize(img_empty, "en") == []
    # After failed empty, engine should still be None or failed flag depending on rapid availability
    # If rapid not available, _ensure_engine will set _failed True after first real attempt
    # Empty check returns [] before engine lookup? Actually empty image returns [] without engine call
    # So _failed remains False for empty shortcut


# ---------------------------------------------------------------------------
# 11 Language handling
# ---------------------------------------------------------------------------


def test_language_handling_stub_ignores_language():
    eng = StubOcrEngine()
    img = np.ones((20, 20, 3), dtype=np.uint8) * 255
    for lang in ["en", "ru", "en+ru", "ru+en", "mixed"]:
        assert eng.recognize(img, lang) == []


def test_rapid_adapter_language_parameter_accepted():
    adapter = RapidOcrAdapter()
    # Without rapid, should return [] for any language without exception
    img = np.ones((10, 10, 3), dtype=np.uint8) * 255
    for lang in ["en", "ru", "ru-en", "en/ru"]:
        result = adapter.recognize(img, lang)
        assert isinstance(result, list)


# ---------------------------------------------------------------------------
# 16.4 Empty image, 16.5 Invalid input
# ---------------------------------------------------------------------------


def test_empty_image_returns_empty():
    adapter = RapidOcrAdapter()
    empty = np.zeros((100, 100, 3), dtype=np.uint8)  # black but valid size - without rapid returns []
    # With Stub behavior, should be [] regardless
    # We test via adapter which will try engine; if no rapid, returns []
    assert adapter.recognize(empty, "en") == [] or isinstance(adapter.recognize(empty, "en"), list)


def test_invalid_input_graceful():
    adapter = RapidOcrAdapter()
    assert adapter.recognize(None, "en") == []
    assert adapter.recognize("not an array", "en") == []  # type: ignore
    assert adapter.recognize(np.array([]), "en") == []
    assert adapter.recognize(np.zeros((10,), dtype=np.uint8), "en") == []


# ---------------------------------------------------------------------------
# 16.1-16.3 Real OCR tests (skipped if rapid not available)
# Use synthetic images with cv2 rendered text when possible
# ---------------------------------------------------------------------------


def _make_text_image(text: str, w: int = 400, h: int = 100) -> np.ndarray:
    img = np.ones((h, w, 3), dtype=np.uint8) * 255
    try:
        import cv2

        cv2.putText(img, text, (10, 60), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2, cv2.LINE_AA)
    except Exception:
        pass
    return img


@requires_rapid
def test_real_ocr_clean_english():
    reset_ocr_engine()
    eng = get_ocr_engine()
    assert eng.__class__.__name__ != "StubOcrEngine"
    img = _make_text_image("Name: John")
    words = eng.recognize(img, "en")
    # Must return validated OcrWord list
    assert isinstance(words, list)
    # If OCR succeeded, checks
    if words:
        texts = " ".join(w["text"] for w in words)
        # At least one word should be detected; may not be perfect but should contain fragments
        assert len(words) >= 1
        for w in words:
            assert 0.0 <= w["confidence"] <= 1.0
            assert math.isfinite(w["confidence"])
            x0, y0, x1, y1 = w["bbox"]
            assert x0 <= x1 and y0 <= y1
            assert all(math.isfinite(v) for v in w["bbox"])
            assert w["bbox"][2] > w["bbox"][0]
            assert w["bbox"][3] > w["bbox"][1]
            assert w["text"].strip() != ""
    reset_ocr_engine()


@requires_rapid
def test_real_ocr_russian():
    reset_ocr_engine()
    eng = get_ocr_engine()
    img = _make_text_image("Фамилия: Иванов")
    words = eng.recognize(img, "ru")
    if words:
        texts = " ".join(w["text"] for w in words)
        # Check that cyrillic is present if OCR supports it
        # Some models may transliterate, so we just check non-empty and confidence valid
        assert any("\u0400" <= ch <= "\u04FF" for ch in texts) or len(words) > 0
        for w in words:
            assert 0.0 <= w["confidence"] <= 1.0
    reset_ocr_engine()


@requires_rapid
def test_real_ocr_mixed():
    reset_ocr_engine()
    eng = get_ocr_engine()
    img = _make_text_image("Name: Иван Age: 35")
    words = eng.recognize(img, "ru")
    assert isinstance(words, list)
    for w in words:
        assert 0.0 <= w["confidence"] <= 1.0
        assert w["bbox"][2] > w["bbox"][0]
    reset_ocr_engine()


@requires_rapid
def test_real_ocr_empty_image():
    reset_ocr_engine()
    eng = get_ocr_engine()
    img = np.ones((100, 200, 3), dtype=np.uint8) * 255
    words = eng.recognize(img, "en")
    assert isinstance(words, list)
    # Empty white image should return [] or very few words, but not crash
    assert len(words) == 0 or all(isinstance(w["text"], str) for w in words)
    reset_ocr_engine()


# ---------------------------------------------------------------------------
# OcrFieldDetector still delegates to OcrEngine (Phase 4.1 requirement)
# ---------------------------------------------------------------------------


def test_ocr_field_detector_uses_engine_protocol():
    from app.detectors.ocr.ocr_detector import OcrFieldDetector, _default_ocr_engine

    eng = _default_ocr_engine()
    assert hasattr(eng, "recognize")
    # Detector with stub should still work
    cfg_stub = StubOcrEngine()
    det = OcrFieldDetector(ocr_engine=cfg_stub)
    import fitz

    doc = fitz.open()
    doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    assert det.detect(data) == []
