"""Unit tests for BlankFieldAdapter coordinate conversion."""
from __future__ import annotations

import pytest

from app.adapters.blank_adapter import BlankFieldAdapter
from app.detectors.models import BBox, DetectedBlank


def _make_blank(
    x: float = 77.5,
    y: float = 39.25,
    width: float = 55.6,
    height: float = 13.74,
    page: int = 0,
    source: str = "UNDERSCORE",
    text: str = "___",
) -> DetectedBlank:
    return DetectedBlank(
        page=page,
        type="TEXT_BLANK",
        source=source,
        bbox=BBox(x=x, y=y, width=width, height=height),
        text=text,
        length=len(text),
        left_context="Q1.1. ",
        right_context="",
    )


class TestCoordinateConversion:
    """Verify PyMuPDF → PDF standard coordinate conversion."""

    def test_top_of_page_conversion(self):
        """First underscore on page 0: y=39.25 from top → 789.01 from bottom."""
        blank = _make_blank(y=39.25, height=13.74)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["rect"]["y"] == pytest.approx(789.01, abs=0.01)
        assert dto["rect"]["x"] == 77.5
        assert dto["rect"]["width"] == 55.6
        assert dto["rect"]["height"] == 13.74

    def test_bottom_of_page_conversion(self):
        """Field at the very bottom of a page."""
        blank = _make_blank(y=820.0, height=10.0)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        # api_y = 842 - (820 + 10) = 12.0
        assert dto["rect"]["y"] == pytest.approx(12.0, abs=0.01)
        assert dto["rect"]["height"] == 10.0

    def test_x_unchanged(self):
        """x coordinate must not be modified."""
        blank = _make_blank(x=123.45)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["rect"]["x"] == 123.45

    def test_width_unchanged(self):
        """width must not be modified."""
        blank = _make_blank(width=99.9)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["rect"]["width"] == 99.9

    def test_height_unchanged(self):
        """height must not be modified."""
        blank = _make_blank(height=7.5)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["rect"]["height"] == 7.5

    def test_deterministic_output(self):
        """Same input always produces the same output."""
        blank = _make_blank()
        dto1 = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)
        dto2 = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto1 == dto2

    def test_page_height_600(self):
        """Conversion works with non-A4 page height."""
        blank = _make_blank(y=50.0, height=20.0)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=600.0)

        # api_y = 600 - (50 + 20) = 530.0
        assert dto["rect"]["y"] == pytest.approx(530.0, abs=0.01)

    def test_field_at_origin(self):
        """Field starting at y=0 (top-left of page)."""
        blank = _make_blank(y=0.0, height=15.0)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        # api_y = 842 - (0 + 15) = 827.0
        assert dto["rect"]["y"] == pytest.approx(827.0, abs=0.01)

    def test_field_spans_full_page_height(self):
        """Field that spans the entire page height."""
        blank = _make_blank(y=0.0, height=842.0)
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        # api_y = 842 - (0 + 842) = 0.0
        assert dto["rect"]["y"] == pytest.approx(0.0, abs=0.01)
        assert dto["rect"]["height"] == 842.0

    def test_id_and_metadata_preserved(self):
        """Non-coordinate fields are preserved correctly."""
        blank = _make_blank(source="UNDERSCORE", text="______")
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["source"] == "UNDERSCORE"
        assert dto["text"] == "______"
        assert dto["confidence"] == 1.0
        assert dto["page"] == 0
        assert dto["id"].startswith("field_")

    def test_known_fixture_values(self):
        """Exact values from Exercise_20260205_114206_0000.pdf page 0, Q1.1."""
        blank = _make_blank(
            x=77.5, y=39.25, width=55.6, height=13.74, page=0,
        )
        dto = BlankFieldAdapter.to_api_dto(blank, page_height=842.0)

        assert dto["rect"]["x"] == 77.5
        assert dto["rect"]["y"] == pytest.approx(789.01, abs=0.01)
        assert dto["rect"]["width"] == 55.6
        assert dto["rect"]["height"] == 13.74
