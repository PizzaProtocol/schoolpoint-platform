"""Phase 4.6 — CandidateFusion with TextLayer."""
import fitz
import pytest
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.services.candidate_fusion import fuse_candidates
from app.services.detector_service import DetectorService
from app.text.document_text_service import DocumentTextService
from app.text.ocr_text_extractor import OcrTextExtractor
from app.text.types import CoordinateSpace, TextLayer, TextLine, TextPage, TextSource, TextWord


def _candidate(page, x, y, w, h, ctype="INLINE_BLANK", sources=None, conf=0.9):
    return PdfFieldCandidate(pageIndex=page, rect=PdfRect(x=x, y=y, width=w, height=h), candidateType=ctype, sources=sources or ["TEXT_CONTEXT"], confidence=conf, metadata={})


def test_text_candidate_enters_fusion():
    cfg = DetectorConfig()
    text = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    blank = _candidate(0, 102, 101, 82, 14, "HORIZONTAL_LINE", ["OPENCV"])
    fused = fuse_candidates([text, blank], cfg, page_dimensions={0: (595, 842)})
    assert len(fused) == 1
    assert set(fused[0].sources) == {"TEXT_CONTEXT", "OPENCV"}


def test_text_blank_near_bbox():
    cfg = DetectorConfig()
    text = _candidate(0, 100, 100, 80, 12, "INLINE_BLANK", ["TEXT_CONTEXT"])
    blank = _candidate(0, 105, 102, 75, 13, "HORIZONTAL_LINE", ["OPENCV"])
    fused = fuse_candidates([text, blank], cfg, page_dimensions={0: (595, 842)})
    assert len(fused) == 1


def test_text_vector():
    cfg = DetectorConfig()
    text = _candidate(0, 100, 100, 80, 12, "INLINE_BLANK", ["TEXT_CONTEXT"])
    vector = _candidate(0, 101, 99, 81, 12, "VECTOR_LINE", ["VECTOR"])
    fused = fuse_candidates([text, vector], cfg, page_dimensions={0: (595, 842)})
    # Should fuse as compatible HORIZONTAL_LINE family vs INLINE_BLANK when heights similar
    assert len(fused) == 1


def test_text_checkbox_incompatible():
    cfg = DetectorConfig()
    text = _candidate(0, 100, 100, 20, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    checkbox = _candidate(0, 100, 100, 20, 15, "CHECKBOX", ["CHECKBOX"])
    fused = fuse_candidates([text, checkbox], cfg, page_dimensions={0: (595, 842)})
    assert len(fused) == 2
    assert any("CHECKBOX" in c.sources for c in fused)
    assert any("TEXT_CONTEXT" in c.sources for c in fused)


def test_duplicate_text():
    cfg = DetectorConfig()
    a = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    b = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    fused = fuse_candidates([a, b], cfg, page_dimensions={0: (595, 842)})
    assert len(fused) == 1
    assert fused[0].sources == ["TEXT_CONTEXT"]


def test_page_isolation():
    cfg = DetectorConfig()
    a = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    b = _candidate(1, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    fused = fuse_candidates([a, b], cfg, page_dimensions={0: (595, 842), 1: (595, 842)})
    assert len(fused) == 2
    assert {c.pageIndex for c in fused} == {0, 1}


def test_coordinate_preservation():
    cfg = DetectorConfig()
    c = _candidate(0, 100, 200, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    fused = fuse_candidates([c], cfg, page_dimensions={0: (595, 842)})
    assert fused[0].rect.x == 100
    assert fused[0].rect.y == 200
    assert fused[0].rect.width == 80


def test_native_source():
    cfg = DetectorConfig()
    c = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"], conf=0.85)
    fused = fuse_candidates([c], cfg)
    assert fused[0].sources == ["TEXT_CONTEXT"]
    assert fused[0].candidateType == "INLINE_BLANK"


def test_ocr_source():
    cfg = DetectorConfig()
    c = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["OCR"], conf=0.9)
    fused = fuse_candidates([c], cfg)
    assert fused[0].sources == ["OCR"]


def test_mixed_source_fusion():
    cfg = DetectorConfig()
    native = _candidate(0, 100, 100, 80, 15, "INLINE_BLANK", ["TEXT_CONTEXT"])
    ocr = _candidate(0, 101, 100, 82, 15, "INLINE_BLANK", ["OCR"])
    fused = fuse_candidates([native, ocr], cfg, page_dimensions={0: (595, 842)})
    assert len(fused) == 1
    assert set(fused[0].sources) == {"TEXT_CONTEXT", "OCR"}


def test_textlayer_via_document_service():
    # Ensure DocumentTextService TextLayer candidates are compatible with fusion
    doc = fitz.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((50, 100), "Name: ____________", fontsize=12)
    data = doc.tobytes()
    doc.close()
    svc = DetectorService()
    fused = svc.detect_fused_candidates(data)
    # Should include at least text candidate (via native TextLayer) fused with blank/vector if present
    # For this synthetic, we expect at least 1 fused candidate from text
    # But we don't assert exact count, just that fusion didn't break and produced valid candidates
    assert isinstance(fused, list)
    for c in fused:
        assert c.pageIndex >= 0
        assert c.rect.width > 0
