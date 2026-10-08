"""Phase 4.4 — OcrTextExtractor tests."""
# pyright: reportGeneralTypeIssues=false
import math
import time

import cv2
import fitz
import numpy as np
import pytest

from app.services.image_preprocessing import DecodedImage, PhotoDiagnostics, PhotoTransform
from app.text.ocr_text_extractor import OcrTextExtractor, _transform_bbox_det_to_orig
from app.text.ocr_engine import OcrWord
from app.text.types import CoordinateSpace, TextSource


class MockEngine:
    def __init__(self, words):  # type: ignore[no-untyped-def]
        self._words = words
        self.calls: list[str] = []

    def recognize(self, image, language):  # type: ignore[no-untyped-def]
        self.calls.append(language)
        return self._words


class FailingEngine:
    def recognize(self, image, language):
        raise RuntimeError("model failure")


def _make_decoded(orig_w=1000, orig_h=800, det_w=None, det_h=None, transform: PhotoTransform | None = None):
    if det_w is None:
        det_w = orig_w
    if det_h is None:
        det_h = orig_h
    gray_orig = np.ones((orig_h, orig_w), dtype=np.uint8) * 255
    gray_det = np.ones((det_h, det_w), dtype=np.uint8) * 255
    pt = transform or PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h, deskew_angle=0.0)
    diag = PhotoDiagnostics()
    return DecodedImage(gray_original=gray_orig, gray_det=gray_det, orig_width=orig_w, orig_height=orig_h, det_width=det_w, det_height=det_h, was_resized=(det_w != orig_w or det_h != orig_h), mime="image/png", photo_transform=pt, photo_diagnostics=diag)


def test_basic_ocr():
    words = [{"text": "Hello", "bbox": [10, 10, 50, 30], "confidence": 0.95}, {"text": "world", "bbox": [60, 10, 100, 30], "confidence": 0.93}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(1000, 800, 1000, 800)
    page = ext.extract_image(decoded, page_index=0, language="en")
    assert page.source == TextSource.OCR
    assert page.coordinate_space == CoordinateSpace.IMAGE_PIXELS_TOP_LEFT
    assert len(page.words) == 2
    assert len(page.lines) == 1
    assert page.words[0].text == "Hello"
    assert page.width == 1000 and page.height == 800


def test_russian():
    words = [{"text": "Привет", "bbox": [10, 10, 60, 30], "confidence": 0.9}, {"text": "мир", "bbox": [70, 10, 100, 30], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded()
    page = ext.extract_image(decoded, language="ru")
    texts = " ".join(w.text for w in page.words)
    assert "Привет" in texts


def test_mixed():
    words = [{"text": "SchoolPoint", "bbox": [0, 0, 80, 20], "confidence": 0.9}, {"text": "школа", "bbox": [90, 0, 130, 20], "confidence": 0.9}, {"text": "123", "bbox": [140, 0, 170, 20], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    page = _extractor_page(words)
    texts = " ".join(w.text for w in page.words)
    assert "SchoolPoint" in texts
    assert "школа" in texts
    assert "123" in texts


def _extractor_page(words, orig_w=1000, orig_h=800):
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(orig_w, orig_h, orig_w, orig_h)
    return ext.extract_image(decoded)


def test_confidence():
    words = [{"text": "hi", "bbox": [0, 0, 10, 10], "confidence": 0.93}]
    page = _extractor_page(words)
    assert page.words[0].confidence == pytest.approx(0.93)
    # None case
    words2 = [{"text": "hi2", "bbox": [0, 0, 10, 10]}]
    page2 = _extractor_page(words2)
    assert page2.words[0].confidence is None or 0 <= page2.words[0].confidence <= 1


def test_empty_ocr():
    ext = OcrTextExtractor(engine=MockEngine([]))
    decoded = _make_decoded()
    page = ext.extract_image(decoded)
    assert page.words == ()
    assert page.lines == ()


def test_ocr_failure_not_masked():
    ext = OcrTextExtractor(engine=FailingEngine())
    decoded = _make_decoded()
    with pytest.raises(RuntimeError, match="OCR engine failure"):
        ext.extract_image(decoded)


def test_no_transform():
    words = [{"text": "A", "bbox": [100, 200, 300, 250], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(1000, 800, 1000, 800)
    page = ext.extract_image(decoded)
    w = page.words[0]
    assert w.bbox.x == pytest.approx(100)
    assert w.bbox.y == pytest.approx(200)
    assert w.bbox.width == pytest.approx(200)
    assert w.bbox.height == pytest.approx(50)


def test_resize():
    # orig 2000x1600 det 1000x800 (scale 0.5)
    words = [{"text": "B", "bbox": [100, 100, 200, 200], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    # need transform with processed 2000x1600 -> det 1000x800
    pt = PhotoTransform(orig_width=2000, orig_height=1600, processed_width=2000, processed_height=1600)
    decoded = _make_decoded(orig_w=2000, orig_h=1600, det_w=1000, det_h=800, transform=pt)
    # need to set was_resized true implicitly
    decoded.was_resized = True
    page = ext.extract_image(decoded)
    w = page.words[0]
    # det 100-> orig 200 (x*2), 100->200, 200->400
    assert w.bbox.x == pytest.approx(200, abs=0.5)
    assert w.bbox.y == pytest.approx(200, abs=0.5)
    assert w.bbox.width == pytest.approx(200, abs=0.5)
    assert w.bbox.height == pytest.approx(200, abs=0.5)


def test_deskew():
    # Create deskew transform 5 degrees
    orig_w, orig_h = 1000, 800
    angle = 5.0
    # create matrices like image_preprocessing does: center (w/2,h/2), getRotationMatrix2D with -angle
    center = (orig_w / 2, orig_h / 2)
    M = cv2.getRotationMatrix2D(center, -angle, 1.0)
    invM = cv2.invertAffineTransform(M)
    pt = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h, deskew_applied=True, deskew_angle=angle, deskew_matrix=M, inv_deskew_matrix=invM)
    # For deskew inverse test: det bbox at center should map near center in orig
    # Use a bbox at detection center
    cx, cy = orig_w / 2, orig_h / 2
    words = [{"text": "deskew", "bbox": [cx - 20, cy - 10, cx + 20, cy + 10], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(orig_w, orig_h, orig_w, orig_h, transform=pt)
    page = ext.extract_image(decoded)
    w = page.words[0]
    # After inverse deskew, center should be approximately same (within 2px)
    orig_cx = w.bbox.x + w.bbox.width / 2
    orig_cy = w.bbox.y + w.bbox.height / 2
    assert abs(orig_cx - cx) < 3
    assert abs(orig_cy - cy) < 3


def test_perspective():
    orig_w, orig_h = 1000, 800
    # simple perspective: quad slightly inset, warp to rect
    quad = np.array([[50, 30], [950, 20], [970, 770], [30, 780]], dtype="float32")
    dst = np.array([[0, 0], [orig_w - 1, 0], [orig_w - 1, orig_h - 1], [0, orig_h - 1]], dtype="float32")
    M = cv2.getPerspectiveTransform(quad, dst)
    invM = np.linalg.inv(M)
    pt = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h, perspective_applied=True, perspective_matrix=M, inv_perspective_matrix=invM, quad=quad)
    # detection bbox at center of warped image
    words = [{"text": "persp", "bbox": [500 - 20, 400 - 10, 500 + 20, 400 + 10], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(orig_w, orig_h, orig_w, orig_h, transform=pt)
    page = ext.extract_image(decoded)
    w = page.words[0]
    # After inverse, should be somewhere near original quad center, not exactly center but within image bounds and not identical to det
    assert 0 <= w.bbox.x <= orig_w
    assert 0 <= w.bbox.y <= orig_h
    assert w.bbox.width > 0 and w.bbox.height > 0
    # Should not be exactly same as det bbox (since perspective warp)
    assert abs(w.bbox.x - 480) > 5 or abs(w.bbox.y - 390) > 5


def test_combined_transform():
    orig_w, orig_h = 2000, 1600
    proc_w, proc_h = 2000, 1600
    det_w, det_h = 1000, 800
    angle = -7.0
    center = (proc_w / 2, proc_h / 2)
    M_deskew = cv2.getRotationMatrix2D(center, -angle, 1.0)
    inv_deskew = cv2.invertAffineTransform(M_deskew)
    quad = np.array([[40, 30], [1960, 20], [1980, 1580], [20, 1570]], dtype="float32")
    dst = np.array([[0, 0], [proc_w - 1, 0], [proc_w - 1, proc_h - 1], [0, proc_h - 1]], dtype="float32")
    M_persp = cv2.getPerspectiveTransform(quad, dst)
    inv_persp = np.linalg.inv(M_persp)
    pt = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=proc_w, processed_height=proc_h, perspective_applied=True, perspective_matrix=M_persp, inv_perspective_matrix=inv_persp, deskew_applied=True, deskew_angle=angle, deskew_matrix=M_deskew, inv_deskew_matrix=inv_deskew)
    words = [{"text": "combo", "bbox": [100, 100, 200, 150], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(orig_w, orig_h, det_w, det_h, transform=pt)
    decoded.was_resized = True
    page = ext.extract_image(decoded)
    w = page.words[0]
    assert w.bbox.width > 0 and w.bbox.height > 0
    assert 0 <= w.bbox.x <= orig_w
    assert 0 <= w.bbox.y <= orig_h
    # Should not be simple scale-only (200,200,400,300) -> check not equal
    assert abs(w.bbox.x - 200) > 5 or abs(w.bbox.y - 200) > 5


def test_round_trip():
    orig_w, orig_h = 1000, 800
    # simple resize only
    pt = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h)
    decoded = _make_decoded(orig_w, orig_h, 500, 400, transform=pt)
    # original point 100,200
    x_orig, y_orig = 100.0, 200.0
    # forward: orig -> proc (identity) -> det (resize 0.5)
    x_proc, y_proc = x_orig, y_orig
    x_det = x_proc * (decoded.det_width / decoded.photo_transform.processed_width)
    y_det = y_proc * (decoded.det_height / decoded.photo_transform.processed_height)
    # inverse via helper
    x_back, y_back = _transform_bbox_det_to_orig([x_det, y_det, x_det + 1, y_det + 1], decoded)[:2]
    # Actually _transform_bbox_det_to_orig returns bbox, but point inverse should be close
    # Instead test point via _transform_point
    from app.text.ocr_text_extractor import _transform_point_det_to_orig
    xb, yb = _transform_point_det_to_orig(x_det, y_det, decoded)
    assert abs(xb - x_orig) < 1.0
    assert abs(yb - y_orig) < 1.0


def test_pdf_scanned_coordinate():
    # Create PDF 1000x800 pt, render scale 2.083 (dpi150)
    doc = fitz.open()
    page = doc.new_page(width=1000, height=800)
    # insert image to make scanned, but for extractor we just need PDF page dims
    data = doc.tobytes()
    doc.close()
    # Mock OCR that returns box at image px 100,200,300,250 (det)
    # For PDF path, scale = dpi/72 = 2.083333, page rendering at that scale
    scale = 150 / 72.0
    words = [{"text": "scanned", "bbox": [100, 200, 300, 250], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    layer = ext.extract_pdf(data, language="en", dpi=150)
    assert len(layer.pages) == 1
    assert layer.pages[0].coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    w = layer.pages[0].words[0]
    # image -> pt: 100/scale =48, 200/scale=96, 300/scale=144, 250/scale=120
    # canonical y = 800 -120 =680
    assert w.bbox.x == pytest.approx(100 / scale, rel=1e-3)
    assert w.bbox.y == pytest.approx(800 - 250 / scale, rel=1e-3)
    assert w.bbox.width == pytest.approx(200 / scale, rel=1e-3)


def test_deterministic_ids():
    words = [{"text": "A", "bbox": [0, 0, 10, 10], "confidence": 0.9}, {"text": "B", "bbox": [20, 0, 30, 10], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded()
    p1 = ext.extract_image(decoded)
    p2 = ext.extract_image(decoded)
    assert [w.id for w in p1.words] == [w.id for w in p2.words]
    assert [l.id for l in p1.lines] == [l.id for l in p2.lines]


def test_performance_1000_words():
    words = [{"text": f"w{i}", "bbox": [i % 100 * 10, i // 100 * 20, i % 100 * 10 + 8, i // 100 * 20 + 10], "confidence": 0.9} for i in range(1000)]
    ext = OcrTextExtractor(engine=MockEngine(words))
    decoded = _make_decoded(2000, 2000, 2000, 2000)
    t0 = time.monotonic()
    page = ext.extract_image(decoded)
    elapsed = time.monotonic() - t0
    assert len(page.words) == 1000
    assert elapsed < 2.0  # should be well under

def test_image_page_dimensions():
    ext = OcrTextExtractor(engine=MockEngine([{"text": "hi", "bbox": [10, 10, 50, 30], "confidence": 0.9}]))
    decoded = _make_decoded(orig_w=1234, orig_h=987, det_w=800, det_h=600)
    page = ext.extract_image(decoded)
    assert page.width == 1234
    assert page.height == 987
    assert page.coordinate_space == CoordinateSpace.IMAGE_PIXELS_TOP_LEFT

def test_thread_safety_no_global_state():
    words = [{"text": "t", "bbox": [0, 0, 10, 10], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))
    import concurrent.futures
    def run(i):
        dec = _make_decoded(1000+i, 800+i, 1000+i, 800+i)
        return ext.extract_image(dec, page_index=i).words[0].bbox.x
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futures = [ex.submit(run, i) for i in range(5)]
        results = [f.result() for f in futures]
    assert len(results) == 5
