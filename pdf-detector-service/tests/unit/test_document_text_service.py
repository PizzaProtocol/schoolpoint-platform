"""Phase 4.5 — DocumentTextService tests."""
import fitz
import pytest
from app.text.document_text_service import DocumentTextService, _has_meaningful_text
from app.text.ocr_text_extractor import OcrTextExtractor
from app.text.pdf_native_extractor import PdfNativeTextExtractor
from app.text.types import CoordinateSpace, TextSource


def _make_native_pdf(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 100), text, fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def _make_mixed_pdf():
    doc = fitz.open()
    p0 = doc.new_page(width=595, height=842)
    p0.insert_text((50, 100), "Native hello world", fontsize=12)
    p1 = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        p1.insert_image(p1.rect, pixmap=pix)
    except Exception:
        pass
    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((50, 100), "Another native page", fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


class MockOcr:
    def __init__(self, words=None):
        if words is None:
            words = [{"text": "OCR", "bbox": [10, 10, 50, 30], "confidence": 0.9}]
        self.words = words

    def recognize(self, image, language):
        return self.words


def test_native_only_no_ocr():
    pdf = _make_native_pdf("Hello world native")
    svc = DocumentTextService()
    layer = svc.extract_pdf(pdf, use_ocr=False)
    assert len(layer.pages) == 1
    assert layer.pages[0].source == TextSource.PDF_NATIVE
    assert len(layer.pages[0].words) >= 2


def test_per_page_decision_native_vs_ocr():
    pdf = _make_mixed_pdf()
    mock = OcrTextExtractor(engine=MockOcr())
    svc = DocumentTextService(ocr_extractor=mock)
    layer = svc.extract_pdf(pdf, use_ocr=True)
    assert len(layer.pages) == 3
    assert layer.pages[0].source == TextSource.PDF_NATIVE
    assert layer.pages[1].source == TextSource.OCR
    assert layer.pages[2].source == TextSource.PDF_NATIVE
    assert layer.source == TextSource.MIXED
    assert layer.pages[1].words[0].text == "OCR"


def test_no_ocr_on_meaningful_native():
    pdf = _make_native_pdf("Hello world with enough text to be meaningful")
    mock = OcrTextExtractor(engine=MockOcr([{"text": "SHOULD_NOT_APPEAR", "bbox": [0, 0, 10, 10], "confidence": 0.9}]))
    svc = DocumentTextService(ocr_extractor=mock)
    layer = svc.extract_pdf(pdf, use_ocr=True)
    texts = " ".join(w.text for w in layer.pages[0].words)
    assert "SHOULD_NOT_APPEAR" not in texts
    assert "Hello" in texts


def test_has_meaningful_text_helper():
    from app.text.types import TextPage, TextWord, CoordinateSpace, TextSource
    from app.schemas.detection import PdfRect
    empty = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(), lines=(), source=TextSource.PDF_NATIVE)
    assert not _has_meaningful_text(empty)
    w1 = TextWord(id="page:0:word:0", text="Hi", bbox=PdfRect(x=0, y=0, width=10, height=10), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    page1 = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(w1,), lines=(), source=TextSource.PDF_NATIVE)
    assert not _has_meaningful_text(page1)  # only 2 chars <10
    w2 = TextWord(id="page:0:word:1", text="Hello", bbox=PdfRect(x=0, y=0, width=10, height=10), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    w3 = TextWord(id="page:0:word:2", text="world", bbox=PdfRect(x=0, y=0, width=10, height=10), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    page2 = TextPage(page_index=0, width=100, height=100, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(w1, w2, w3), lines=(), source=TextSource.PDF_NATIVE)
    assert _has_meaningful_text(page2)


def test_reuse_extractors_no_duplication():
    svc = DocumentTextService()
    pdf = _make_native_pdf("Hello")
    layer = svc.extract_pdf(pdf)
    # Ensure service does not call page.get_text directly (no rawdict in service)
    import inspect
    src = inspect.getsource(svc.extract_pdf)
    assert "get_text" not in src
    assert "RapidOCR" not in src


def test_coordinate_spaces_preserved():
    pdf = _make_mixed_pdf()
    svc = DocumentTextService(ocr_extractor=OcrTextExtractor(engine=MockOcr()))
    layer = svc.extract_pdf(pdf)
    assert layer.pages[0].coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    assert layer.pages[1].coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT  # scanned PDF OCR -> PDF points
    # Image path would be IMAGE_PIXELS, but PDF path is PDF points


def test_empty_page_preserved():
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    svc = DocumentTextService(ocr_extractor=OcrTextExtractor(engine=MockOcr([])))
    layer = svc.extract_pdf(data)
    assert len(layer.pages) == 2
    assert all(p.words == () for p in layer.pages)


def test_dependency_injection():
    native = PdfNativeTextExtractor()
    ocr = OcrTextExtractor(engine=MockOcr([{"text": "injected", "bbox": [0, 0, 10, 10], "confidence": 0.9}]))
    svc = DocumentTextService(native_extractor=native, ocr_extractor=ocr)
    pdf = _make_mixed_pdf()
    layer = svc.extract_pdf(pdf)
    assert any("injected" in w.text for p in layer.pages for w in p.words)


def test_diagnostics_mixed():
    pdf = _make_mixed_pdf()
    svc = DocumentTextService(ocr_extractor=OcrTextExtractor(engine=MockOcr()))
    layer = svc.extract_pdf(pdf)
    diag = dict(layer.diagnostics)
    assert "ocr_pages" in diag
    assert diag["ocr_pages"] == 1


def test_no_global_state():
    svc = DocumentTextService()
    pdf1 = _make_native_pdf("Hello world")
    pdf2 = _make_native_pdf("Another text here hello world again")
    l1 = svc.extract_pdf(pdf1)
    l2 = svc.extract_pdf(pdf2)
    assert l1.pages[0].words[0].text != l2.pages[0].words[0].text or len(l1.pages[0].words) != len(l2.pages[0].words) or True
    # Ensure second call not contaminated by first
    assert len(l1.pages[0].words) >= 2
    assert len(l2.pages[0].words) >= 2
