"""Phase 4.6.1 — OCR single execution via TextLayer."""
import fitz
import pytest
from app.services.detector_service import DetectorService
from app.text.ocr_text_extractor import OcrTextExtractor


class CountingMock:
    def __init__(self):
        self.calls = 0
        self.languages = []
    def recognize(self, image, language):
        self.calls += 1
        return []


def _native_pdf():
    doc = fitz.open()
    p = doc.new_page(width=595, height=842)
    p.insert_text((50, 100), "Native hello world with enough chars to be meaningful and more text here", fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_pdf(pages=1):
    doc = fitz.open()
    for _ in range(pages):
        p = doc.new_page(width=595, height=842)
        pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
        try:
            p.insert_image(p.rect, pixmap=pix)
        except: pass
    data = doc.tobytes()
    doc.close()
    return data


def test_native_1_page_0_calls():
    pdf = _native_pdf()
    mock = CountingMock()
    svc = DetectorService()
    # inject shared mock into DocumentTextService
    svc._document_text_service._ocr = OcrTextExtractor(engine=mock)
    svc._ocr_detector._engine = mock  # type: ignore
    svc.detect_fused_candidates(pdf)
    svc.detect_all(pdf)
    assert mock.calls == 0, f"native should be 0, got {mock.calls}"


def test_scanned_1_page_1_call():
    pdf = _scanned_pdf(1)
    mock = CountingMock()
    svc = DetectorService()
    svc._document_text_service._ocr = OcrTextExtractor(engine=mock)
    # legacy not used, so only document service counts
    svc._ocr_detector._engine = mock  # type: ignore
    # Use fused pipeline which now only uses DocumentTextService
    svc.detect_fused_candidates(pdf)
    # Should be 1 (only DocumentTextService), not 2
    assert mock.calls == 1, f"scanned 1 page should be 1, got {mock.calls}"


def test_scanned_3_pages_3_calls():
    pdf = _scanned_pdf(3)
    mock = CountingMock()
    svc = DetectorService()
    svc._document_text_service._ocr = OcrTextExtractor(engine=mock)
    svc._ocr_detector._engine = mock  # type: ignore
    svc.detect_fused_candidates(pdf)
    assert mock.calls == 3, f"scanned 3 pages should be 3, got {mock.calls}"


def test_mixed_4_pages_2_calls():
    doc = fitz.open()
    p0 = doc.new_page(width=595, height=842)
    p0.insert_text((50, 100), "Native page one with text", fontsize=12)
    p1 = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        p1.insert_image(p1.rect, pixmap=pix)
    except: pass
    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((50, 100), "Native page three with text", fontsize=12)
    p3 = doc.new_page(width=595, height=842)
    try:
        p3.insert_image(p3.rect, pixmap=pix)
    except: pass
    data = doc.tobytes()
    doc.close()
    mock = CountingMock()
    svc = DetectorService()
    svc._document_text_service._ocr = OcrTextExtractor(engine=mock)
    svc._ocr_detector._engine = mock  # type: ignore
    svc.detect_fused_candidates(data)
    assert mock.calls == 2, f"mixed 4 pages should be 2, got {mock.calls}"


def test_api_single_execution_via_detect_all():
    pdf = _scanned_pdf(1)
    mock = CountingMock()
    svc = DetectorService()
    svc._document_text_service._ocr = OcrTextExtractor(engine=mock)
    svc._ocr_detector._engine = mock  # type: ignore
    svc.detect_all(pdf)
    # detect_all now uses TextLayer (1 call), not legacy OCR, so 1
    assert mock.calls == 1


def test_production_no_fallback():
    # Ensure detect_text_candidates does not fallback to legacy rawdict detector
    import inspect
    src = inspect.getsource(DetectorService.detect_text_candidates)
    assert "self._text_context_detector.detect(" not in src
    # should directly use enrich_layer on DocumentTextService
    assert "enrich_layer" in src
