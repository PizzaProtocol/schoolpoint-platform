"""Integration tests for UnderscoreBlankDetector against real PDF fixture."""
from __future__ import annotations

import os

import fitz
import pytest

from app.detectors.text.underscore_detector import UnderscoreBlankDetector

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "..", "fixtures")
FIXTURE_PDF = os.path.join(FIXTURES_DIR, "Exercise_20260205_114206_0000.pdf")


@pytest.fixture(scope="module")
def exercise_blanks() -> list:
    """Detect all underscore blanks across all pages of the exercise fixture."""
    detector = UnderscoreBlankDetector(min_underscore_len=2)
    doc = fitz.open(FIXTURE_PDF)
    all_blanks = []
    for page_num in range(len(doc)):
        page_data = doc[page_num].get_text("rawdict")
        all_blanks.extend(detector.detect(page_data, page_num))
    doc.close()
    return all_blanks


class TestUnderscoreFixtureGolden:
    """Golden tests against Exercise_20260205_114206_0000.pdf."""

    def test_page_0_count(self, exercise_blanks):
        page0 = [b for b in exercise_blanks if b.page == 0]
        assert len(page0) == 28

    def test_page_1_count(self, exercise_blanks):
        page1 = [b for b in exercise_blanks if b.page == 1]
        assert len(page1) == 11

    def test_page_2_count(self, exercise_blanks):
        page2 = [b for b in exercise_blanks if b.page == 2]
        assert len(page2) == 12

    def test_total_count(self, exercise_blanks):
        assert len(exercise_blanks) == 51

    def test_all_blanks_are_underscore_source(self, exercise_blanks):
        for b in exercise_blanks:
            assert b.type == "TEXT_BLANK"
            assert b.source == "UNDERSCORE"

    def test_all_blanks_have_positive_bbox(self, exercise_blanks):
        for b in exercise_blanks:
            assert b.bbox.width > 0
            assert b.bbox.height > 0

    def test_all_blanks_have_text(self, exercise_blanks):
        for b in exercise_blanks:
            assert b.text is not None
            assert len(b.text) >= 2
            assert b.text.startswith("_")

    def test_all_blanks_have_context(self, exercise_blanks):
        for b in exercise_blanks:
            assert isinstance(b.left_context, str)
            assert isinstance(b.right_context, str)


@pytest.fixture(scope="module")
def exercise_pdf_bytes() -> bytes:
    if not os.path.exists(FIXTURE_PDF):
        pytest.skip("Exercise_20260205_114206_0000.pdf not found")
    with open(FIXTURE_PDF, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def pipeline_fields(exercise_pdf_bytes) -> list:
    """Run detect_underscore_fields() through the full service pipeline."""
    from app.services.detector_service import DetectorService
    service = DetectorService()
    return service.detect_underscore_fields(exercise_pdf_bytes)


class TestUnderscorePipeline:
    """Verify underscore detection through the full service pipeline (with coordinate conversion)."""

    def test_pipeline_returns_fields(self, pipeline_fields):
        assert len(pipeline_fields) > 0

    def test_pipeline_total_count(self, pipeline_fields):
        assert len(pipeline_fields) == 51

    def test_all_fields_have_required_keys(self, pipeline_fields):
        for f in pipeline_fields:
            assert "page" in f
            assert "rect" in f
            assert "source" in f
            assert "type" in f
            assert "confidence" in f

    def test_all_fields_are_underscore_source(self, pipeline_fields):
        for f in pipeline_fields:
            assert f["source"] == "UNDERSCORE"

    def test_all_fields_are_text_type(self, pipeline_fields):
        for f in pipeline_fields:
            assert f["type"] == "TEXT_BLANK"

    def test_coords_in_bottom_left_pdf_space(self, pipeline_fields):
        """After coordinate conversion, y must be >= 0 (bottom-left origin)."""
        for f in pipeline_fields:
            rect = f["rect"]
            assert rect["y"] >= 0.0, (
                f"field y={rect['y']} should be >= 0 in PDF coords"
            )
            assert rect["width"] > 0
            assert rect["height"] > 0

    def test_page_coverage(self, pipeline_fields):
        """Fields should span multiple pages."""
        pages = {f["page"] for f in pipeline_fields}
        assert len(pages) >= 2

    def test_text_field_shape_matches_frontend_contract(self, pipeline_fields):
        """Fields must match what the frontend expects."""
        for f in pipeline_fields:
            rect = f["rect"]
            assert isinstance(rect["x"], (int, float))
            assert isinstance(rect["y"], (int, float))
            assert isinstance(rect["width"], (int, float))
            assert isinstance(rect["height"], (int, float))
