"""Phase 4.2 — Unified Text Model & Coordinate Normalization tests."""
from __future__ import annotations

import math
import random

import pytest
from app.schemas.detection import PdfRect
from app.text.coords import image_bbox_to_rect, pdf_top_left_bbox_to_canonical
from app.text.text_normalizer import normalize_ocr_word, normalize_ocr_words, normalize_pdf_word
from app.text.types import (
    CoordinateSpace,
    TextLayer,
    TextLine,
    TextPage,
    TextSource,
    TextWord,
    validate_layer,
    validate_page,
    validate_word,
)


# 20.1 PDF coordinate conversion
def test_pdf_coordinate_conversion_basic():
    # page 1000x800, bbox [100,200,300,250] top-left -> canonical x100 y550 w200 h50
    rect = pdf_top_left_bbox_to_canonical(100, 200, 300, 250, 800)
    assert rect.x == 100
    assert rect.y == 550  # 800-250
    assert rect.width == 200
    assert rect.height == 50


def test_pdf_normalize_word_basic():
    w = normalize_pdf_word([100, 200, 300, 250], "hello", page_index=0, page_height=800, word_index=0)
    assert w.bbox.x == 100
    assert w.bbox.y == 550
    assert w.bbox.width == 200
    assert w.bbox.height == 50
    assert w.coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    assert w.source == TextSource.PDF_NATIVE
    assert w.id == "page:0:word:0"


# 20.2 PDF top boundary
def test_pdf_top_boundary():
    # bbox touching top y0=0
    rect = pdf_top_left_bbox_to_canonical(10, 0, 110, 20, 800)
    assert rect.y == 780  # 800-20
    w = normalize_pdf_word([0, 0, 100, 10], "top", page_index=0, page_height=800, word_index=1)
    assert w.bbox.y == 790


# 20.3 PDF bottom boundary
def test_pdf_bottom_boundary():
    # bbox touching bottom y1=800
    rect = pdf_top_left_bbox_to_canonical(10, 780, 110, 800, 800)
    assert rect.y == 0
    assert rect.height == 20


# 20.4 IMAGE OCR
def test_image_ocr_normalization():
    ocr = {"text": "John", "bbox": [100, 200, 300, 250], "confidence": 0.9}
    w = normalize_ocr_word(ocr, page_index=2, word_index=5, language="en")
    assert w.bbox.x == 100
    assert w.bbox.y == 200
    assert w.bbox.width == 200
    assert w.bbox.height == 50
    assert w.coordinate_space == CoordinateSpace.IMAGE_PIXELS_TOP_LEFT
    assert w.source == TextSource.OCR
    assert w.id == "page:2:word:5"


def test_image_bbox_to_rect():
    r = image_bbox_to_rect(100, 200, 300, 250)
    assert r.x == 100 and r.y == 200 and r.width == 200 and r.height == 50


# 20.5 Confidence
def test_confidence_variants():
    for conf in [None, 0, 0.5, 1]:
        ocr = {"text": "hi", "bbox": [0, 0, 10, 10], "confidence": conf if conf is not None else 0.9}
        # pdf word path
        if conf is None:
            w = normalize_pdf_word([0, 0, 10, 10], "hi", page_index=0, page_height=100, word_index=0, confidence=None)
            assert w.confidence is None
        else:
            w2 = normalize_pdf_word([0, 0, 10, 10], "hi", page_index=0, page_height=100, word_index=0, confidence=conf)
            assert w2.confidence == conf
    # invalid confidence rejected
    with pytest.raises(ValueError):
        normalize_pdf_word([0, 0, 10, 10], "hi", page_index=0, page_height=100, word_index=0, confidence=1.5)
    with pytest.raises(ValueError):
        normalize_pdf_word([0, 0, 10, 10], "hi", page_index=0, page_height=100, word_index=0, confidence=float("nan"))


# 20.6 Invalid bbox
def test_invalid_bbox_rejected():
    with pytest.raises(ValueError):
        pdf_top_left_bbox_to_canonical(float("nan"), 0, 10, 10, 100)
    with pytest.raises(ValueError):
        pdf_top_left_bbox_to_canonical(0, 0, 10, float("inf"), 100)
    with pytest.raises(ValueError):
        pdf_top_left_bbox_to_canonical(0, 0, 0, 10, 100)  # zero width
    # valid case should not raise
    assert image_bbox_to_rect(0, 0, 10, 10).width == 10
    with pytest.raises(ValueError):
        normalize_ocr_word({"text": "hi", "bbox": [0, 0, 10], "confidence": 0.9}, page_index=0, word_index=0)
    with pytest.raises(ValueError):
        normalize_ocr_word({"text": "hi", "bbox": [float("nan"), 0, 10, 10], "confidence": 0.9}, page_index=0, word_index=0)
    # malformed ocr skipped in batch
    words = normalize_ocr_words(
        [
            {"text": "good", "bbox": [0, 0, 10, 10], "confidence": 0.9},
            {"text": "", "bbox": [0, 0, 10, 10], "confidence": 0.9},
            {"text": "bad", "bbox": [float("nan"), 0, 10, 10], "confidence": 0.9},
        ],
        page_index=0,
    )
    assert len(words) == 1 and words[0].text == "good"


# 20.7 Deterministic IDs
def test_deterministic_ids():
    ocr = {"text": "hello", "bbox": [0, 0, 10, 10], "confidence": 0.9}
    w1 = normalize_ocr_word(ocr, page_index=1, word_index=3)
    w2 = normalize_ocr_word(ocr, page_index=1, word_index=3)
    assert w1.id == w2.id == "page:1:word:3"
    # different index -> different id
    w3 = normalize_ocr_word(ocr, page_index=1, word_index=4)
    assert w3.id != w1.id
    # pdf also deterministic
    p1 = normalize_pdf_word([0, 0, 10, 10], "hi", page_index=2, page_height=100, word_index=7)
    p2 = normalize_pdf_word([0, 0, 10, 10], "hi", page_index=2, page_height=100, word_index=7)
    assert p1.id == p2.id


# 20.8 Immutable model
def test_immutable():
    w = normalize_ocr_word({"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.9}, page_index=0, word_index=0)
    with pytest.raises((AttributeError, TypeError)):
        w.text = "changed"  # type: ignore
    with pytest.raises((AttributeError, TypeError)):
        w.bbox = PdfRect(x=1, y=1, width=1, height=1)  # type: ignore
    page = TextPage(
        page_index=0,
        width=100,
        height=100,
        coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
        words=(w,),
        lines=(),
        source=TextSource.OCR,
    )
    with pytest.raises((AttributeError, TypeError)):
        page.width = 200  # type: ignore


# 20.9 Page invariants
def test_page_invariants_word_page_mismatch():
    w = normalize_ocr_word({"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.9}, page_index=0, word_index=0)
    # try to insert word from page 0 into page 1 -> validate should fail
    bad_page = TextPage(
        page_index=1,
        width=100,
        height=100,
        coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
        words=(w,),  # w.page_index 0 != page 1
        lines=(),
        source=TextSource.OCR,
    )
    with pytest.raises(ValueError, match="page_index"):
        validate_page(bad_page)


def test_page_invariants_coordinate_space_mismatch():
    w = normalize_ocr_word({"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.9}, page_index=0, word_index=0)
    bad_page = TextPage(
        page_index=0,
        width=100,
        height=100,
        coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,  # mismatch
        words=(w,),
        lines=(),
        source=TextSource.OCR,
    )
    with pytest.raises(ValueError, match="coordinate_space"):
        validate_page(bad_page)


def test_word_out_of_bounds():
    w = normalize_ocr_word({"text": "hi", "bbox": [95, 95, 110, 110], "confidence": 0.9}, page_index=0, word_index=0)
    page = TextPage(
        page_index=0,
        width=100,
        height=100,
        coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
        words=(w,),
        lines=(),
        source=TextSource.OCR,
    )
    with pytest.raises(ValueError, match="out of page"):
        validate_page(page)


# 20.10 Mixed pages
def test_mixed_pages_layer():
    w_pdf = normalize_pdf_word([10, 10, 50, 30], "native", page_index=0, page_height=100, word_index=0)
    w_ocr = normalize_ocr_word({"text": "ocr", "bbox": [10, 10, 50, 30], "confidence": 0.9}, page_index=1, word_index=0)
    page0 = TextPage(
        page_index=0,
        width=100,
        height=100,
        coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
        words=(w_pdf,),
        lines=(),
        source=TextSource.PDF_NATIVE,
    )
    page1 = TextPage(
        page_index=1,
        width=200,
        height=200,
        coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
        words=(w_ocr,),
        lines=(),
        source=TextSource.OCR,
    )
    layer = TextLayer(pages=(page0, page1), source=TextSource.MIXED, language="ru")
    assert layer.aggregate_source == TextSource.MIXED
    validate_layer(layer)
    # uniform source layer
    layer2 = TextLayer(pages=(page0,), source=TextSource.PDF_NATIVE)
    assert layer2.aggregate_source == TextSource.PDF_NATIVE


def test_layer_all_ocr():
    ws = normalize_ocr_words(
        [{"text": "a", "bbox": [0, 0, 10, 10], "confidence": 0.9}, {"text": "b", "bbox": [15, 0, 25, 10], "confidence": 0.8}],
        page_index=0,
    )
    page = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT, words=ws, lines=(), source=TextSource.OCR)
    layer = TextLayer(pages=(page,), source=TextSource.OCR)
    assert layer.aggregate_source == TextSource.OCR


# Line invariants
def test_line_invariants():
    w1 = normalize_ocr_word({"text": "hello", "bbox": [0, 0, 20, 10], "confidence": 0.9}, page_index=0, word_index=0)
    w2 = normalize_ocr_word({"text": "world", "bbox": [25, 0, 45, 10], "confidence": 0.9}, page_index=0, word_index=1)
    line_bbox = PdfRect(x=0, y=0, width=45, height=10)
    line = TextLine(
        id="page:0:line:0",
        text="hello world",
        bbox=line_bbox,
        words=(w1, w2),
        page_index=0,
        source=TextSource.OCR,
        coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
    )
    page = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT, words=(w1, w2), lines=(line,), source=TextSource.OCR)
    validate_page(page)


# OcrWord vs TextWord boundary
def test_ocrword_not_textword():
    from app.text.ocr_engine import OcrWord as AdapterWord

    adapter: AdapterWord = {"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.9}
    domain = normalize_ocr_word(adapter, page_index=0, word_index=0)
    assert isinstance(domain, TextWord)
    assert domain.text == adapter["text"]
    # adapter still dict, domain is dataclass with id/space/source


# Backward compat re-exports
def test_phase41_backward_compat():
    from app.detectors.ocr.ocr_detector import OcrWord, OcrEngine, StubOcrEngine, _default_ocr_engine

    assert OcrWord is not None
    assert OcrEngine is not None
    assert StubOcrEngine is not None
    eng = _default_ocr_engine()
    assert hasattr(eng, "recognize")


# Scanned PDF support: OCR source + PDF coordinate space allowed
def test_scanned_pdf_ocr_with_pdf_space():
    ocr = {"text": "field", "bbox": [10, 10, 50, 30], "confidence": 0.9}
    # Simulate Phase 4.4: OCR word already mapped to PDF canonical via external transform
    w = normalize_ocr_word(ocr, page_index=0, word_index=0, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT)
    assert w.source == TextSource.OCR
    assert w.coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    page = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(w,), lines=(), source=TextSource.OCR)
    validate_page(page)


# Property-style random bbox
def test_property_random_bbox_invariants():
    for _ in range(20):
        x0 = random.uniform(0, 80)
        y0 = random.uniform(0, 80)
        w = random.uniform(5, 20)
        h = random.uniform(5, 20)
        x1 = x0 + w
        y1 = y0 + h
        # image
        r = image_bbox_to_rect(x0, y0, x1, y1)
        assert r.width == pytest.approx(w)
        assert r.height == pytest.approx(h)
        assert r.x == pytest.approx(x0)
        # pdf
        page_h = 100
        rp = pdf_top_left_bbox_to_canonical(x0, y0, x1, y1, page_h)
        assert rp.width == pytest.approx(w)
        assert rp.height == pytest.approx(h)


def test_no_numpy_or_fitz_in_model():
    w = normalize_ocr_word({"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.9}, page_index=0, word_index=0)
    # Ensure no numpy array stored
    assert not hasattr(w, "image")
    assert not hasattr(w, "page")
    page = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT, words=(w,), lines=(), source=TextSource.OCR)
    assert not hasattr(page, "image")
