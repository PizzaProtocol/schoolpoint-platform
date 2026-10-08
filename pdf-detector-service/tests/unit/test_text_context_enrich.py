"""Phase 4.5 — TextContextDetector enrich via TextLayer."""
import fitz
from app.detectors.text.text_context_detector import TextContextDetector
from app.text.document_text_service import DocumentTextService
from app.text.ocr_text_extractor import OcrTextExtractor
from app.text.pdf_native_extractor import PdfNativeTextExtractor
from app.text.types import CoordinateSpace, TextSource


def _native_layer_with_text(text: str):
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 100), text, fontsize=12)
    data = doc.tobytes()
    doc.close()
    return PdfNativeTextExtractor().extract(data)


def test_enrich_underscore_native():
    layer = _native_layer_with_text("Name: ____________")
    det = TextContextDetector()
    cands = det.enrich_layer(layer)
    assert len(cands) == 1
    assert cands[0].sources == ["TEXT_CONTEXT"]
    assert cands[0].rect.width > 30
    assert cands[0].pageIndex == 0
    # ensure coordinates are canonical bottom-left (y ~ 700)
    assert 700 < cands[0].rect.y < 800


def test_enrich_gap_native():
    # Gap via large space between words, but requires underscore present per current logic
    # So use line with underscore to enable gap detection: "Hello ___ world" gap heuristic not needed,
    # but we test gap between words with underscore elsewhere
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    # Insert with large gap via separate spans? Simpler: use TextLayer with manually crafted words
    from app.text.types import TextPage, TextWord, TextLine
    from app.schemas.detection import PdfRect
    w1 = TextWord(id="page:0:word:0", text="Name:", bbox=PdfRect(x=50, y=700, width=40, height=12), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    w2 = TextWord(id="page:0:word:1", text="____________", bbox=PdfRect(x=120, y=700, width=80, height=12), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    w3 = TextWord(id="page:0:word:2", text="Date:", bbox=PdfRect(x=250, y=700, width=40, height=12), confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0)
    line = TextLine(id="page:0:line:0", text="Name: ____________ Date:", bbox=PdfRect(x=50, y=700, width=240, height=12), words=(w1, w2, w3), page_index=0, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT)
    page = TextPage(page_index=0, width=595, height=842, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(w1, w2, w3), lines=(line,), source=TextSource.PDF_NATIVE)
    from app.text.types import TextLayer
    layer = TextLayer(pages=(page,), source=TextSource.PDF_NATIVE, language=None)
    cands = TextContextDetector().enrich_layer(layer)
    # Should find underscore word
    assert len(cands) >= 1
    assert any(c.rect.x == 120 for c in cands)


def test_enrich_ocr_same_logic():
    # Create OCR TextLayer via mock
    class MockOcr:
        def recognize(self, image, lang):
            return [{"text": "Name:", "bbox": [10, 10, 50, 30], "confidence": 0.9}, {"text": "____________", "bbox": [60, 10, 140, 30], "confidence": 0.9}]
    from app.services.image_preprocessing import DecodedImage, PhotoTransform, PhotoDiagnostics
    import numpy as np
    gray = np.ones((100, 200), dtype=np.uint8) * 255
    pt = PhotoTransform(orig_width=200, orig_height=100, processed_width=200, processed_height=100)
    diag = PhotoDiagnostics()
    decoded = DecodedImage(gray_original=gray, gray_det=gray, orig_width=200, orig_height=100, det_width=200, det_height=100, was_resized=False, mime="image/png", photo_transform=pt, photo_diagnostics=diag)
    ocr = OcrTextExtractor(engine=MockOcr())
    page = ocr.extract_image(decoded, page_index=0, language="en")
    # page is OCR IMAGE_PIXELS
    # Enrich should work same as native (coordinate space different but logic same)
    det = TextContextDetector()
    cands = det.enrich(page)
    assert len(cands) >= 1
    assert cands[0].sources == ["TEXT_CONTEXT"]


def test_no_rawdict_in_detector():
    import inspect
    src = inspect.getsource(TextContextDetector)
    assert "get_text" not in src
    assert "rawdict" not in src
    assert "page.get_text" not in src


def test_document_service_ocr_enrich_flow():
    doc = fitz.open()
    p0 = doc.new_page(width=595, height=842)
    p0.insert_text((50, 100), "Native hello world", fontsize=12)
    p1 = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        p1.insert_image(p1.rect, pixmap=pix)
    except: pass
    data = doc.tobytes()
    doc.close()

    class MockOcr2:
        def recognize(self, image, lang):
            # For scanned page, return underscore word
            return [{"text": "____________", "bbox": [10, 10, 90, 30], "confidence": 0.9}]

    svc = DocumentTextService(ocr_extractor=OcrTextExtractor(engine=MockOcr2()))
    layer = svc.extract_pdf(data)
    assert layer.source == TextSource.MIXED
    det = TextContextDetector()
    cands = det.enrich_layer(layer)
    # Should find at least one underscore from OCR page
    assert len(cands) >= 1
    assert any(c.pageIndex == 1 for c in cands)


def test_parity_native_and_ocr():
    # Same text, native vs OCR should both produce field via same detector
    native_layer = _native_layer_with_text("Test __________ end")
    det = TextContextDetector()
    cands_native = det.enrich_layer(native_layer)
    # OCR mock same text
    class MockOcr3:
        def recognize(self, image, lang):
            return [{"text": "Test", "bbox": [10, 10, 40, 30], "confidence": 0.9}, {"text": "__________", "bbox": [50, 10, 130, 30], "confidence": 0.9}, {"text": "end", "bbox": [140, 10, 170, 30], "confidence": 0.9}]
    import numpy as np
    from app.services.image_preprocessing import DecodedImage, PhotoDiagnostics, PhotoTransform
    gray = np.ones((100, 200), dtype=np.uint8) * 255
    pt = PhotoTransform(orig_width=200, orig_height=100, processed_width=200, processed_height=100)
    decoded = DecodedImage(gray_original=gray, gray_det=gray, orig_width=200, orig_height=100, det_width=200, det_height=100, was_resized=False, mime="image/png", photo_transform=pt, photo_diagnostics=PhotoDiagnostics())
    ocr_page = OcrTextExtractor(engine=MockOcr3()).extract_image(decoded, page_index=0)
    from app.text.types import TextLayer
    ocr_layer = TextLayer(pages=(ocr_page,), source=TextSource.OCR, language=None)
    cands_ocr = det.enrich_layer(ocr_layer)
    assert len(cands_native) == len(cands_ocr)
    assert len(cands_native) >= 1


def test_backward_compat_detect_still_works():
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 100), "Name: ____________", fontsize=12)
    data = doc.tobytes()
    doc.close()
    det = TextContextDetector()
    cands_old = det.detect(data)
    # also via DocumentTextService
    layer = PdfNativeTextExtractor().extract(data)
    cands_new = det.enrich_layer(layer)
    assert len(cands_old) == len(cands_new)
    assert len(cands_old) >= 1
