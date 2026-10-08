"""Regression: raster checkbox detection is banned on DIGITAL pages.

Architectural rule: on DIGITAL pages interactive fields come solely from PDF
structure (AcroForm / vector drawings / explicit underscore blanks). The
raster OpenCV checkbox path may run ONLY on RASTER/MIXED pages, because on
digital pages vector-font glyph cavities (love/doing/oh/before) survive
binarization as micro-CHECKBOX boxes.

Covers:
- pure-text digital page -> zero CHECKBOX fields, page listed as skipped;
- digital page WITH a vector checkbox rect -> CHECKBOX still present
  (vector path is the sanctioned DIGITAL source);
- scanned page with a drawn checkbox image -> CHECKBOX still recovered
  (raster path allowed on RASTER);
- scan pipeline emits no LINEBLANK on digital pages.
"""
from __future__ import annotations

import io

import fitz
import numpy as np
import pytest
from PIL import Image

from app.detector.config import DetectorConfig
from app.detectors.checkbox_detector import CheckboxDetector
from app.services.detector_service import DetectorService
from app.text.ocr_text_extractor import OcrTextExtractor

_SCALE = 150 / 72
_PAGE_W = 595.0
_PAGE_H = 842.0


class _NoopOcr:
    def recognize(self, image, language):
        return []


def _svc() -> DetectorService:
    svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
    svc._document_text_service._ocr = OcrTextExtractor(engine=_NoopOcr())
    return svc


def _digital_text_pdf() -> bytes:
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_text((50, 100), "I love doing exercises, oh, before school", fontsize=12)
    p.insert_text((50, 130), "Read the text about love and doing things", fontsize=12)
    p.insert_text((50, 160), "Name: ____________", fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def _digital_vector_checkbox_pdf() -> bytes:
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_text((80, 100), "I agree with the rules", fontsize=12)
    # Explicit vector checkbox rect — sanctioned DIGITAL source, must survive.
    p.draw_rect(fitz.Rect(50, 88, 65, 103))
    data = doc.tobytes()
    doc.close()
    return data


def _digital_text_with_background_pdf() -> bytes:
    """Digital exercise page with native text over a full-page background image.

    Exact bug scenario: a decorative substrate previously flipped the page
    to raster-allowed via the image-only probe, letting the raster checkbox
    path emit glyph-cavity frames inside Oh/of/you/Situation.
    """
    img = np.full((40, 40, 3), 238, dtype=np.uint8)
    png = io.BytesIO()
    Image.fromarray(img).save(png, format="PNG")
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_image(p.rect, stream=png.getvalue())
    p.insert_text((50, 100), "Oh, look at the Situation of you and of us", fontsize=12)
    p.insert_text((50, 130), "Name: ____________", fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_checkbox_pdf() -> bytes:
    w_px = int(round(_PAGE_W * _SCALE))
    h_px = int(round(_PAGE_H * _SCALE))
    img = np.full((h_px, w_px), 255, dtype=np.uint8)
    # Hollow square ~30pt border 2px, canonical y=600.
    top = int(round((_PAGE_H - (600.0 + 30.0)) * _SCALE))
    bottom = int(round((_PAGE_H - 600.0) * _SCALE))
    left = int(round(420.0 * _SCALE))
    right = int(round(450.0 * _SCALE))
    b = 2
    img[top : top + b, left:right] = 0
    img[bottom - b : bottom, left:right] = 0
    img[top:bottom, left : left + b] = 0
    img[top:bottom, right - b : right] = 0
    png = io.BytesIO()
    Image.fromarray(img).save(png, format="PNG")
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_image(p.rect, stream=png.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


class TestDigitalRasterCheckboxBan:
    def test_digital_text_page_has_no_checkbox(self):
        fields, diag = _svc().detect_all(_digital_text_pdf())
        checkboxes = [f for f in fields if f.get("type") == "CHECKBOX"]
        assert checkboxes == []
        assert diag["checkbox_raster_skipped_digital_pages"] == [0]
        assert diag["checkbox_raster_allowed_pages"] == []
        assert diag["scan_text"] == 0
        assert not [f for f in fields if f.get("source") == "LINEBLANK"]

    def test_digital_text_page_has_no_checkbox_scan_toggle_off(self):
        svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=False))
        svc._document_text_service._ocr = OcrTextExtractor(engine=_NoopOcr())
        fields, diag = svc.detect_all(_digital_text_pdf())
        assert [f for f in fields if f.get("type") == "CHECKBOX"] == []
        assert diag["checkbox_raster_skipped_digital_pages"] == [0]

    def test_digital_vector_checkbox_survives(self):
        fields, diag = _svc().detect_all(_digital_vector_checkbox_pdf())
        checkboxes = [f for f in fields if f.get("type") == "CHECKBOX"]
        assert checkboxes, "vector checkbox on DIGITAL page must be kept"
        assert all(f["page"] == 0 for f in checkboxes)

    def test_scanned_checkbox_still_recovered(self):
        fields, diag = _svc().detect_all(_scanned_checkbox_pdf())
        checkboxes = [f for f in fields if f.get("type") == "CHECKBOX"]
        assert checkboxes, "raster checkbox on RASTER page must be recovered"
        assert diag["checkbox_raster_allowed_pages"] == [0]
        assert diag["checkbox_raster_skipped_digital_pages"] == []

    def test_digital_text_with_background_image_has_no_checkbox(self):
        # Bug scenario: native text over a full-page background substrate.
        # The image-only probe used to flip this page to raster-allowed.
        fields, diag = _svc().detect_all(_digital_text_with_background_pdf())
        assert [f for f in fields if f.get("type") == "CHECKBOX"] == []
        assert diag["checkbox_raster_skipped_digital_pages"] == [0]
        assert diag["checkbox_raster_allowed_pages"] == []

    def test_digital_text_with_background_image_scan_toggle_off(self):
        svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=False))
        svc._document_text_service._ocr = OcrTextExtractor(engine=_NoopOcr())
        fields, diag = svc.detect_all(_digital_text_with_background_pdf())
        assert [f for f in fields if f.get("type") == "CHECKBOX"] == []
        assert diag["checkbox_raster_skipped_digital_pages"] == [0]
        assert diag["checkbox_raster_allowed_pages"] == []

    def test_detector_level_gating(self):
        pdf = _digital_text_pdf()
        det = CheckboxDetector(DetectorConfig())
        legacy = det.detect(pdf)  # None -> legacy all-pages behavior
        gated = det.detect(pdf, raster_allowed_pages=set())
        # Vector path is identical in both; raster path is what gating removes.
        legacy_raster = [c for c in legacy if not (c.metadata or {}).get("vector")]
        gated_raster = [c for c in gated if not (c.metadata or {}).get("vector")]
        assert gated_raster == []
        assert len(gated) == len(legacy) - len(legacy_raster)
