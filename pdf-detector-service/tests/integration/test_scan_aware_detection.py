"""Integration tests for the scan-aware detection pipeline (Phase 10).

Covers per-page classification, LINEBLANK/CHECKBOX recovery on scanned
pages, toggle parity, coordinate mapping, single-OCR-pass sharing, and
negative fixtures (grids, borders, letter rows).
"""
import io

import fitz
import numpy as np
import pytest
from PIL import Image

from app.detector.config import DetectorConfig
from app.detectors.scan import ScanAwarePdfDetector
from app.services.detector_service import DetectorService
from app.text.ocr_text_extractor import OcrTextExtractor

_SCALE = 150 / 72
_PAGE_W = 595.0
_PAGE_H = 842.0
_PX_W = int(round(_PAGE_W * _SCALE))  # 1240
_PX_H = int(round(_PAGE_H * _SCALE))  # 1754


class CountOcr:
    """OCR mock that counts calls and returns no words."""

    def __init__(self):
        self.calls = 0

    def recognize(self, image, language):
        self.calls += 1
        return []


def _px(v: float) -> int:
    return int(round(v * _SCALE))


def _fill(img, y, h, x, w, value=0):
    row_top = _px(_PAGE_H - (y + h))
    row_bottom = _px(_PAGE_H - y)
    col_left = _px(x)
    col_right = _px(x + w)
    img[max(0, row_top):row_bottom, col_left:col_right] = value


def _draw_hline(img, x=75.0, y=600.0, w=250.0, h=2.0, value=0):
    _fill(img, y, h, x, w, value)


def _draw_checkbox(img, x=420.0, y=600.0, size=30.0, value=0, border_px=2):
    top = _px(_PAGE_H - (y + size))
    bottom = _px(_PAGE_H - y)
    left = _px(x)
    right = _px(x + size)
    img[top : top + border_px, left:right] = value
    img[bottom - border_px : bottom, left:right] = value
    img[top:bottom, left : left + border_px] = value
    img[top:bottom, right - border_px : right] = value


def _base_img(page_w=_PAGE_W, page_h=_PAGE_H):
    return np.full((_px(page_h), _px(page_w)), 255, dtype=np.uint8)


def _embed(img, page_w=_PAGE_W, page_h=_PAGE_H) -> bytes:
    png = io.BytesIO()
    Image.fromarray(img).save(png, format="PNG")
    doc = fitz.open()
    p = doc.new_page(width=page_w, height=page_h)
    p.insert_image(p.rect, stream=png.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_with_blanks_and_box():
    img = _base_img()
    _draw_hline(img, x=75.0, y=200.0, w=250.0)
    _draw_hline(img, x=75.0, y=260.0, w=250.0)
    _draw_hline(img, x=75.0, y=320.0, w=250.0)
    _draw_checkbox(img)
    return _embed(img)


def _digital_pdf():
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_text((50, 100), "Name: ____________", fontsize=12)
    p.insert_text((50, 130), "Date: ____________", fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_grid_page():
    img = _base_img()
    for yy in range(100, 1600, 120):
        _fill(img, _PAGE_H - yy, 2.0, 60.0, 1080.0)
    for xx in range(200, 1100, 200):
        _fill(img, _PAGE_H - 100, 1100.0, xx, 2.0)
    return _embed(img)


def _scanned_border_page():
    img = _base_img()
    _fill(img, 3.0, 3.0, 3.0, _PAGE_W - 6.0)
    _fill(img, _PAGE_H - 6.0, 3.0, 3.0, _PAGE_W - 6.0)
    _fill(img, 3.0, _PAGE_H - 6.0, 3.0, 3.0)
    _fill(img, 3.0, _PAGE_H - 6.0, _PAGE_W - 6.0, 3.0)
    return _embed(img)


def _scanned_letter_rows():
    img = _base_img()
    y_top = _PAGE_H - 700.0
    for row in range(6):
        x = 100.0
        for _ in range(12):
            _fill(img, y_top, 22.0, x, 14.0)
            x += 42.0
        y_top -= 50.0
    return _embed(img)


def _scanned_mixed_draw():
    img = _base_img()
    _draw_hline(img, x=75.0, y=600.0, w=250.0)
    return img


@pytest.fixture()
def detector() -> DetectorService:
    svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
    return svc


def _mock_ocr(svc: DetectorService) -> CountOcr:
    counter = CountOcr()
    svc._document_text_service._ocr = OcrTextExtractor(engine=counter)
    svc._ocr_detector._engine = counter
    return counter


@pytest.fixture()
def scan() -> ScanAwarePdfDetector:
    return ScanAwarePdfDetector(DetectorConfig())


class TestClassification:
    def test_digital_page_is_digital(self, scan):
        result = scan.detect(_digital_pdf(), text_layer=None)
        assert result.diagnostics["page_classification"] == {0: "DIGITAL"}

    def test_scanned_page_is_raster(self, scan):
        result = scan.detect(_scanned_with_blanks_and_box(), text_layer=None)
        assert result.diagnostics["page_classification"][0] == "RASTER"

    def test_mixed_page(self, scan):
        img = _scanned_mixed_draw()
        doc = fitz.open()
        p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
        p.insert_text((50, 100), "A multi line text sentence with words on this page", fontsize=12)
        png = io.BytesIO()
        Image.fromarray(img).save(png, format="PNG")
        p.insert_image(p.rect, stream=png.getvalue())
        data = doc.tobytes()
        doc.close()
        result = scan.detect(data, text_layer=None)
        assert result.diagnostics["page_classification"][0] == "MIXED"

    def test_multipage_mixed_document(self, detector):
        img = _base_img()
        _draw_hline(img, x=75.0, y=600.0, w=250.0)
        scanned = _embed(img)
        doc = fitz.open()
        d = doc.new_page(width=_PAGE_W, height=_PAGE_H)
        d.insert_text((50, 100), "Cover page text for a mixed document here", fontsize=12)
        s = doc.new_page(width=_PAGE_W, height=_PAGE_H)
        png = io.BytesIO()
        Image.fromarray(img).save(png, format="PNG")
        s.insert_image(s.rect, stream=png.getvalue())
        data = doc.tobytes()
        doc.close()
        _mock_ocr(detector)
        fields, diag = detector.detect_all(data)
        assert diag["page_classification"] == {0: "DIGITAL", 1: "RASTER"}
        lineblanks = [f for f in fields if f.get("source") == "LINEBLANK"]
        assert lineblanks, "scanned page blank not recovered"
        assert all(f["page"] == 1 for f in lineblanks)


class TestScanTextRecovery:
    def test_blank_lines_recovered_on_scanned_page(self, detector):
        _mock_ocr(detector)
        fields, diag = detector.detect_all(_scanned_with_blanks_and_box())
        lineblanks = [f for f in fields if f.get("source") == "LINEBLANK"]
        assert lineblanks, "no LINEBLANK recovered"
        assert diag["scan_text"] >= 3
        assert diag["scan_enabled"] is True

    def test_lineblank_coordinates_are_canonical(self, detector):
        _mock_ocr(detector)
        fields, _ = detector.detect_all(_scanned_with_blanks_and_box())
        lineblanks = [f for f in fields if f.get("source") == "LINEBLANK"]
        for f in lineblanks:
            r = f["rect"]
            assert 0 <= r["x"]
            assert r["x"] + r["width"] <= _PAGE_W + 1e-6
            assert 0 <= r["y"]
            assert r["y"] + r["height"] <= _PAGE_H + 1e-6

    def test_checkbox_recovered_on_scanned_page(self, detector):
        _mock_ocr(detector)
        fields, diag = detector.detect_all(_scanned_with_blanks_and_box())
        checkboxes = [f for f in fields if f.get("type") == "CHECKBOX"]
        assert checkboxes
        assert diag["scan_checkbox"] >= 1

    def test_scanned_line_present_in_scan_diagnostics(self, scan):
        result = scan.detect(_scanned_with_blanks_and_box(), text_layer=None)
        assert result.diagnostics["scan_text"] >= 1

    def test_digital_pdf_untouched_by_scan(self, detector):
        _mock_ocr(detector)
        fields, diag = detector.detect_all(_digital_pdf())
        assert not [f for f in fields if f.get("source") == "LINEBLANK"]
        assert diag["scan_text"] == 0


class TestToggleParity:
    def test_scanned_output_differs_with_scan_off(self):
        svc_off = DetectorService(DetectorConfig(scan_aware_detection_enabled=False))
        _mock_ocr(svc_off)
        fields_off, diag_off = svc_off.detect_all(_scanned_with_blanks_and_box())
        svc_on = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
        _mock_ocr(svc_on)
        fields_on, diag_on = svc_on.detect_all(_scanned_with_blanks_and_box())
        assert diag_off.get("scan_enabled") is None
        assert not [f for f in fields_off if f.get("source") == "LINEBLANK"]
        assert diag_on["scan_enabled"] is True
        assert [f for f in fields_on if f.get("source") == "LINEBLANK"]

    def test_digital_output_identical_when_toggle_off(self):
        svc_off = DetectorService(DetectorConfig(scan_aware_detection_enabled=False))
        _mock_ocr(svc_off)
        f_off, _ = svc_off.detect_all(_digital_pdf())
        svc_on = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
        _mock_ocr(svc_on)
        f_on, _ = svc_on.detect_all(_digital_pdf())
        assert f_off == f_on

    def test_single_ocr_pass_shared_between_tracks(self):
        svc_on = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
        counter_on = _mock_ocr(svc_on)
        svc_on.detect_all(_scanned_with_blanks_and_box())
        svc_off = DetectorService(DetectorConfig(scan_aware_detection_enabled=False))
        counter_off = _mock_ocr(svc_off)
        svc_off.detect_all(_scanned_with_blanks_and_box())
        assert counter_on.calls == counter_off.calls


class TestNegatives:
    def test_grid_page_produces_no_scan_text(self, scan):
        result = scan.detect(_scanned_grid_page(), text_layer=None)
        assert result.lineblank_dicts == []

    def test_border_only_page_produces_no_scan_text(self, scan):
        result = scan.detect(_scanned_border_page(), text_layer=None)
        assert result.lineblank_dicts == []

    def test_letter_rows_produce_no_scan_text(self, scan):
        result = scan.detect(_scanned_letter_rows(), text_layer=None)
        assert result.lineblank_dicts == []


class TestOcrContextEndToEnd:
    def test_no_ocr_words_is_noop(self, scan):
        result = scan.detect(_scanned_with_blanks_and_box(), text_layer=None)
        assert result.diagnostics["scan_ocr_enriched"] == 0