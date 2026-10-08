"""Integration tests for DottedBlankDetector against real PDF fixture."""
from __future__ import annotations

import os

import pytest

from app.detector.config import DetectorConfig
from app.detectors.visual.dotted_detector import DottedBlankDetector
from app.services.detector_service import DetectorService
from app.services.pdf_renderer import render_pdf_pages_to_grayscale

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "..", "fixtures")
FIXTURE_PDF = os.path.join(FIXTURES_DIR, "Exercise _20251204_112116_0000.pdf")


@pytest.fixture(scope="module")
def exercise_pdf_bytes() -> bytes:
    if not os.path.exists(FIXTURE_PDF):
        pytest.skip("Exercise _20251204_112116_0000.pdf not found")
    with open(FIXTURE_PDF, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def dotted_blanks(exercise_pdf_bytes) -> list:
    """Detect all dotted blanks across all pages of the exercise fixture."""
    cfg = DetectorConfig()
    det = DottedBlankDetector(cfg)

    all_blanks = []
    for pi, (gray, pw, ph) in enumerate(
        render_pdf_pages_to_grayscale(exercise_pdf_bytes, cfg.dpi),
    ):
        all_blanks.extend(det.detect(gray, pi, pw, ph))
    return all_blanks


@pytest.fixture(scope="module")
def pipeline_fields(exercise_pdf_bytes) -> list:
    """Run the full detect_all() pipeline on the exercise fixture."""
    service = DetectorService()
    fields, _ = service.detect_all(exercise_pdf_bytes)
    return fields


class TestDottedFixtureGolden:
    """Golden tests against Exercise _20251204_112116_0000.pdf."""

    def test_total_count(self, dotted_blanks):
        assert len(dotted_blanks) == 45

    def test_page_0_count(self, dotted_blanks):
        page0 = [b for b in dotted_blanks if b.page == 0]
        assert len(page0) == 35

    def test_page_1_count(self, dotted_blanks):
        page1 = [b for b in dotted_blanks if b.page == 1]
        assert len(page1) == 10

    def test_all_are_dotted_source(self, dotted_blanks):
        for b in dotted_blanks:
            assert b.type == "DOTTED_BLANK"
            assert b.source == "DOTTED"

    def test_all_have_positive_bbox(self, dotted_blanks):
        for b in dotted_blanks:
            assert b.bbox.width > 0
            assert b.bbox.height > 0

    def test_all_have_dot_count(self, dotted_blanks):
        for b in dotted_blanks:
            if b.length is not None:
                assert b.length >= 5

    def test_page_0_has_wide_blanks(self, dotted_blanks):
        page0 = [b for b in dotted_blanks if b.page == 0]
        assert len(page0) >= 30

    def test_no_table_lines_detected(self, dotted_blanks):
        """Table H-lines (solid, not dotted) must not be detected as blanks."""
        table_h_y_pt = [252.5, 277.4, 314.9, 347.0, 386.9]
        for b in dotted_blanks:
            if b.page == 1:
                for thy in table_h_y_pt:
                    assert abs(b.bbox.y - thy) > 5, (
                        f"Blank y={b.bbox.y:.1f} too close to table line y={thy:.1f}"
                    )

    def test_separators_excluded(self, dotted_blanks):
        """Solid and dotted separators above the table are NOT blanks."""
        for b in dotted_blanks:
            if b.page == 1:
                assert abs(b.bbox.y - 222.7) > 5
                assert abs(b.bbox.y - 237.6) > 5

    def test_blank_heights_reasonable(self, dotted_blanks):
        """Dotted blank bboxes should be reasonable height (not thin lines)."""
        for b in dotted_blanks:
            assert b.bbox.height < 20.0, (
                f"Blank height {b.bbox.height:.1f}pt seems too large for dotted sequence"
            )

    def test_page_1_has_wide_blanks(self, dotted_blanks):
        page1 = [b for b in dotted_blanks if b.page == 1]
        wide = [b for b in page1 if b.bbox.width > 40]
        assert len(wide) >= 1

    def test_page_0_has_dots_in_lower_region(self, dotted_blanks):
        """Page 0 should have dotted blanks in the lower region (y > 400)."""
        page0 = [b for b in dotted_blanks if b.page == 0]
        lower = [b for b in page0 if b.bbox.y > 400]
        assert len(lower) >= 2

    # ------------------------------------------------------------------
    # Page 1: the 10 target fields (11)-(20)
    # ------------------------------------------------------------------

    def test_page_1_inline_fields_present(self, dotted_blanks):
        """Fields (11)-(16) must be detected at expected positions."""
        page1 = [b for b in dotted_blanks if b.page == 1]
        expected = [
            (181.0, 97.4),    # (11)
            (314.4, 132.0),   # (12)
            (229.4, 167.5),   # (13)
            (361.0, 167.5),   # (14)
            (185.3, 184.8),   # (15)
            (129.6, 202.6),   # (16)
        ]
        for ex, ey in expected:
            assert any(
                abs(b.bbox.x - ex) < 4.0 and abs(b.bbox.y - ey) < 2.0
                for b in page1
            ), f"missing inline field near ({ex}, {ey})"

    def test_page_1_table_fields_present(self, dotted_blanks):
        """Fields (17)-(20) must be detected inside the table cells."""
        page1 = [b for b in dotted_blanks if b.page == 1]
        expected = [
            (389.3, 298.6),   # (17)
            (238.1, 333.1),   # (18)
            (496.8, 333.1),   # (19)
            (237.6, 369.6),   # (20)
        ]
        for ex, ey in expected:
            assert any(
                abs(b.bbox.x - ex) < 4.0 and abs(b.bbox.y - ey) < 2.0
                for b in page1
            ), f"missing table field near ({ex}, {ey})"

    def test_page_1_table_fields_in_cells(self, dotted_blanks):
        """Table dots must be inside cells, not on the cell H-lines."""
        page1 = [b for b in dotted_blanks if b.page == 1]
        in_cell = [b for b in page1 if 250.0 <= b.bbox.y <= 390.0]
        for b in in_cell:
            assert b.bbox.width <= 60.0


class TestDetectAllPipeline:
    """Full detect_all() pipeline: OPENCV solid + DOTTED on page 1."""

    def test_total_count(self, pipeline_fields):
        assert len(pipeline_fields) == 51

    def test_page_0_count(self, pipeline_fields):
        page0 = [f for f in pipeline_fields if f["page"] == 0]
        assert len(page0) == 41

    def test_page_1_count(self, pipeline_fields):
        page1 = [f for f in pipeline_fields if f["page"] == 1]
        assert len(page1) == 10

    def test_page_0_all_opencv(self, pipeline_fields):
        page0 = [f for f in pipeline_fields if f["page"] == 0]
        assert all(f["source"] == "OPENCV" for f in page0)

    def test_page_1_all_dotted(self, pipeline_fields):
        page1 = [f for f in pipeline_fields if f["page"] == 1]
        assert all(f["source"] == "DOTTED" for f in page1)

    def test_fields_ready_for_frontend(self, pipeline_fields):
        for f in pipeline_fields:
            assert {"page", "rect", "confidence", "source"} <= set(f.keys())
            assert {"x", "y", "width", "height"} <= set(f["rect"].keys())
            assert 0.0 <= f["confidence"] <= 1.0

    def test_no_dotted_duplicates_on_page0(self, pipeline_fields):
        """Page 0 dotted thin-line duplicates of OPENCV blanks are removed."""
        page0_dotted = [f for f in pipeline_fields
                        if f["page"] == 0 and f["source"] == "DOTTED"]
        assert page0_dotted == []

    def test_page1_dotted_coords_normalized(self, pipeline_fields):
        """Page 1 DOTTED fields must be in bottom-left PDF coordinates."""
        page1 = [f for f in pipeline_fields if f["page"] == 1]
        page_h_pt = 841.9
        for f in page1:
            assert f["rect"]["y"] >= 0.0
            assert f["rect"]["y"] + f["rect"]["height"] <= page_h_pt + 1.0

    def test_confidence_field_present(self, pipeline_fields):
        for f in pipeline_fields:
            if f["source"] == "DOTTED":
                assert f["confidence"] == 1.0
