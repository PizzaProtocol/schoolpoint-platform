"""Visual-quality regression tests: photos, wide worksheet lines, text FPs."""
from __future__ import annotations

import io

import fitz
import numpy as np
import pytest
from PIL import Image

from app.detectors.raster_guard import build_page_rasters, filter_graphic_fields
from app.detectors.scan import ScanAwarePdfDetector
from app.detector.config import DetectorConfig
from app.services.detector_service import DetectorService
from app.text.ocr_text_extractor import OcrTextExtractor

_GRAPHIC_SOURCES = {"OPENCV", "LINEBLANK", "DOTTED", "VECTOR"}


class _NoOcr:
    def recognize(self, image, language):  # noqa: ANN001 - test double
        return []


def _service() -> DetectorService:
    svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=True))
    svc._document_text_service._ocr = OcrTextExtractor(engine=_NoOcr())
    svc._ocr_detector._engine = _NoOcr()
    return svc


def _graphic_fields(fields: list[dict]) -> list[dict]:
    return [f for f in fields if f.get("source") in _GRAPHIC_SOURCES]


def _colour_photo_pdf() -> bytes:
    """Full-page saturated gradient with strong horizontal photo edges."""
    height, width = 842, 595
    y, x = np.mgrid[0:height, 0:width]
    img = np.zeros((height, width, 3), dtype=np.uint8)
    img[..., 0] = (170 + 80 * np.sin(x / 35)).clip(0, 255)
    img[..., 1] = (110 + 90 * np.cos(y / 25)).clip(0, 255)
    img[..., 2] = (70 + 120 * np.sin((x + y) / 45)).clip(0, 255)
    # High-contrast horizontal edges inside the photo (inside page margins).
    for yy in range(120, 700, 40):
        img[yy : yy + 3, 70:525, :] = 15
    png = io.BytesIO()
    Image.fromarray(img).save(png, format="PNG")
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(page.rect, stream=png.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def _wide_worksheet_lines_pdf() -> bytes:
    """Worksheet with a series of ~85%-width answer lines + decorative rules."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    for y in (120, 220, 320):
        page.insert_text((70, y), "Complete the sentence", fontsize=12)
        shape = page.new_shape()
        shape.draw_line(fitz.Point(45, y + 14), fitz.Point(550, y + 14))
        shape.finish(color=(0, 0, 0), width=0.8)
        shape.commit()
    # Large heading + wide decorative separator.
    page.insert_text((70, 460), "Section title", fontsize=16)
    shape = page.new_shape()
    shape.draw_line(fitz.Point(45, 474), fitz.Point(550, 474))
    shape.finish(color=(0, 0, 0), width=0.8)
    shape.commit()
    # Smaller heading underline decoy.
    page.insert_text((70, 560), "Chapter", fontsize=14)
    shape = page.new_shape()
    shape.draw_line(fitz.Point(70, 572), fitz.Point(210, 572))
    shape.finish(color=(0, 0, 0), width=0.8)
    shape.commit()
    data = doc.tobytes()
    doc.close()
    return data


def _rendered_text_pdf() -> bytes:
    """Raster page with bold text rows that morphologically look like lines."""
    src = fitz.open()
    page = src.new_page(width=595, height=842)
    for i in range(5):
        page.insert_text(
            (35, 120 + i * 70),
            "Practice: for 2 hours. (I started playing) and still going on.",
            fontsize=16,
            fontname="hebo",
        )
    pix = page.get_pixmap(matrix=fitz.Matrix(150 / 72, 150 / 72), alpha=False)
    png = pix.tobytes("png")
    src.close()
    doc = fitz.open()
    out_page = doc.new_page(width=595, height=842)
    out_page.insert_image(out_page.rect, stream=png)
    data = doc.tobytes()
    doc.close()
    return data


class TestPhotoAreaSuppression:
    def test_colour_photo_edges_do_not_produce_line_fields(self):
        pdf = _colour_photo_pdf()
        svc = _service()
        fields, diag = svc.detect_all(pdf)
        # The raw scan layer really did see line-like photo edges...
        assert diag["scan_text"] >= 1
        # ...but the paper-background guard removed all of them.
        assert _graphic_fields(fields) == []
        assert diag["raster_guard_background_dropped"] >= 1
        assert diag["_raw_lines"] == []


class TestWideWorksheetLineSeries:
    def test_series_of_wide_answer_lines_becomes_fields(self):
        pdf = _wide_worksheet_lines_pdf()
        fields, diag = _service().detect_all(pdf)
        assert diag["long_line_filtered"] == 2
        line_fields = _graphic_fields(fields)
        assert len(line_fields) == 3
        for field in line_fields:
            rect = field["rect"]
            assert rect["width"] / 595.0 >= 0.80
            assert field.get("source") == "VECTOR"
        ys = sorted(round(f["rect"]["y"], 1) for f in line_fields)
        assert ys == pytest.approx([507.2, 607.2, 707.2], abs=1.0)


class TestTextFalsePositiveGuard:
    def test_rendered_text_rows_produce_no_line_fields_or_suggestions(self):
        pdf = _rendered_text_pdf()
        raw_scan = ScanAwarePdfDetector(DetectorConfig()).detect(pdf, text_layer=None)
        # Fixture really triggers the lenient raster line detector over glyphs.
        assert len(raw_scan.lineblank_dicts) >= 1

        fields, diag = _service().detect_all(pdf)
        assert _graphic_fields(fields) == []
        assert diag["_raw_lines"] == []
        assert diag["raster_guard_glyph_dropped"] >= 1

    def test_native_word_overlap_rejects_line_through_text_but_keeps_blank_area(self):
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        page.insert_text(
            (70, 200),
            "Practice: for 2 hours. (I started playing)",
            fontsize=18,
            fontname="hebo",
        )
        pdf = doc.tobytes()
        doc.close()
        cfg = DetectorConfig()
        contexts = build_page_rasters(pdf, cfg, [0])
        assert contexts
        # Baseline through the word bbox (canonical y ~646).
        through_text = {
            "page": 0,
            "source": "OPENCV",
            "candidateType": "HORIZONTAL_LINE",
            "rect": {"x": 70, "y": 646, "width": 260, "height": 2},
        }
        on_blank = {
            "page": 0,
            "source": "OPENCV",
            "candidateType": "HORIZONTAL_LINE",
            "rect": {"x": 70, "y": 500, "width": 260, "height": 2},
        }
        kept, stats = filter_graphic_fields([through_text, on_blank], contexts)
        assert kept == [on_blank]
        assert stats.glyph_dropped == 1
