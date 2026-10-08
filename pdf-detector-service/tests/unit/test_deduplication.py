"""Unit tests for cross-detector field deduplication."""
from __future__ import annotations

import pytest

from app.services.detector_service import (
    _deduplicate_fields,
    _rect_horiz_overlap,
    _rect_iou,
    _rect_vert_gap,
)


class TestRectIoU:
    """Verify the IoU calculation between two rectangles."""

    def test_identical_rectangles(self):
        assert _rect_iou((10, 20, 50, 10), (10, 20, 50, 10)) == pytest.approx(1.0)

    def test_no_overlap(self):
        assert _rect_iou((0, 0, 10, 10), (20, 20, 10, 10)) == 0.0

    def test_partial_overlap(self):
        # 25 overlap / 75 union = 0.333...
        iou = _rect_iou((0, 0, 10, 10), (5, 0, 10, 10))
        assert iou == pytest.approx(1 / 3, abs=0.01)

    def test_one_inside_another(self):
        # inner 5x5=25 / outer 10x10=100 = 0.25
        iou = _rect_iou((0, 0, 10, 10), (2, 2, 5, 5))
        assert iou == pytest.approx(0.25, abs=0.01)

    def test_touching_edges_no_overlap(self):
        assert _rect_iou((0, 0, 10, 10), (10, 0, 10, 10)) == 0.0

    def test_zero_area_rect(self):
        assert _rect_iou((5, 5, 0, 0), (0, 0, 10, 10)) == 0.0


class TestRectHorizOverlap:
    """Verify horizontal-overlap ratio helper."""

    def test_full_overlap_identical(self):
        assert _rect_horiz_overlap((10, 0, 50, 5), (10, 0, 50, 5)) == 1.0

    def test_partial_overlap_shorter_covers_most(self):
        # shorter (x=20..40) inside longer (x=10..70) → 1.0
        assert _rect_horiz_overlap((10, 0, 60, 5), (20, 0, 20, 5)) == 1.0

    def test_no_horizontal_overlap(self):
        assert _rect_horiz_overlap((0, 0, 10, 5), (50, 0, 10, 5)) == 0.0

    def test_zero_width(self):
        assert _rect_horiz_overlap((0, 0, 0, 5), (10, 0, 10, 5)) == 0.0


class TestRectVertGap:
    """Verify vertical-gap helper."""

    def test_overlapping_gap_zero(self):
        assert _rect_vert_gap((0, 0, 5, 10), (0, 5, 5, 10)) == 0.0

    def test_adjacent_gap_zero(self):
        # b starts exactly where a ends → gap 0
        assert _rect_vert_gap((0, 0, 5, 10), (0, 10, 5, 10)) == 0.0

    def test_gap_above(self):
        assert _rect_vert_gap((0, 0, 5, 10), (0, 15, 5, 10)) == 5.0

    def test_gap_below(self):
        assert _rect_vert_gap((0, 15, 5, 10), (0, 0, 5, 10)) == 5.0


class TestDeduplicateFields:
    """Verify field deduplication with source priority."""

    def _field(
        self,
        source: str,
        x: float = 10,
        y: float = 20,
        w: float = 50,
        h: float = 10,
    ) -> dict:
        return {
            "page": 0,
            "source": source,
            "rect": {"x": x, "y": y, "width": w, "height": h},
            "confidence": 0.9,
        }

    def test_identical_underscore_and_opencv_keeps_underscore(self):
        """IDENTICAL rectangles from UNDERSCORE + OPENCV: one remains, source UNDERSCORE."""
        u = self._field("UNDERSCORE")
        o = self._field("OPENCV")
        result = _deduplicate_fields([u, o], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_strongly_overlapping_underscore_and_opencv(self):
        """Strongly overlapping UNDERSCORE + OPENCV: one remains, source UNDERSCORE."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o = self._field("OPENCV", x=12, y=21, w=48, h=9)
        result = _deduplicate_fields([u, o], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_non_overlapping_fields_both_remain(self):
        """Non-overlapping UNDERSCORE + OPENCV: both remain."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o = self._field("OPENCV", x=200, y=400, w=50, h=10)
        result = _deduplicate_fields([u, o], iou_threshold=0.5)

        assert len(result) == 2

    def test_opencv_only_field_remains(self):
        """OPENCV-only field: remains."""
        o = self._field("OPENCV")
        result = _deduplicate_fields([o], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "OPENCV"

    def test_acroform_beats_underscore(self):
        """ACROFORM + UNDERSCORE overlap: ACROFORM wins."""
        a = self._field("ACROFORM", x=10, y=20, w=50, h=10)
        u = self._field("UNDERSCORE", x=11, y=21, w=49, h=9)
        result = _deduplicate_fields([a, u], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "ACROFORM"

    def test_opencv_underscore_overlap_underscore_wins(self):
        """UNDERSCORE + OPENCV overlap: UNDERSCORE wins."""
        o = self._field("OPENCV", x=10, y=20, w=50, h=10)
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        result = _deduplicate_fields([o, u], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_dedup_independent_of_input_order(self):
        """Deduplication must be independent of input ordering."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o = self._field("OPENCV", x=10, y=20, w=50, h=10)

        result1 = _deduplicate_fields([u, o], iou_threshold=0.5)
        result2 = _deduplicate_fields([o, u], iou_threshold=0.5)

        assert len(result1) == 1
        assert len(result2) == 1
        assert result1[0]["source"] == result2[0]["source"] == "UNDERSCORE"

    def test_three_sources_acroform_wins(self):
        """ACROFORM + UNDERSCORE + OPENCV: ACROFORM wins."""
        a = self._field("ACROFORM", x=10, y=20, w=50, h=10)
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o = self._field("OPENCV", x=10, y=20, w=50, h=10)
        result = _deduplicate_fields([a, u, o], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "ACROFORM"

    def test_low_iou_keeps_both(self):
        """Below IoU threshold: both fields remain."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o = self._field("OPENCV", x=100, y=200, w=50, h=10)
        # IoU = 0, well below 0.5
        result = _deduplicate_fields([u, o], iou_threshold=0.5)

        assert len(result) == 2

    def test_exact_iou_threshold_boundary(self):
        """At exactly the IoU threshold: considered duplicate."""
        u = self._field("UNDERSCORE", x=0, y=0, w=10, h=10)
        # Same rect → IoU = 1.0 ≥ threshold
        o = self._field("OPENCV", x=0, y=0, w=10, h=10)
        result = _deduplicate_fields([u, o], iou_threshold=1.0)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_empty_input(self):
        """Empty input returns empty output."""
        result = _deduplicate_fields([], iou_threshold=0.5)
        assert result == []

    def test_single_field(self):
        """Single field returns as-is."""
        f = self._field("UNDERSCORE")
        result = _deduplicate_fields([f], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_preserves_first_occurrence_order(self):
        """Kept fields maintain their original insertion order."""
        u1 = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        o1 = self._field("OPENCV", x=200, y=200, w=30, h=5)
        u2 = self._field("UNDERSCORE", x=100, y=100, w=20, h=8)

        result = _deduplicate_fields([u1, o1, u2], iou_threshold=0.5)

        assert len(result) == 3
        assert result[0]["source"] == "UNDERSCORE"
        assert result[1]["source"] == "OPENCV"
        assert result[2]["source"] == "UNDERSCORE"

    def test_rect_dict_without_source_deduplicated_by_overlap(self):
        """Fields without 'source' key are still deduplicated by IoU."""
        f1 = {"page": 0, "rect": {"x": 10, "y": 20, "width": 50, "height": 10}}
        f2 = {"page": 0, "rect": {"x": 10, "y": 20, "width": 50, "height": 10}}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)

        assert len(result) == 1

    def test_rect_dict_without_source_different_positions_kept(self):
        """Fields without 'source' key at different positions are kept."""
        f1 = {"page": 0, "rect": {"x": 10, "y": 20, "width": 50, "height": 10}}
        f2 = {"page": 0, "rect": {"x": 200, "y": 200, "width": 50, "height": 10}}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)

        assert len(result) == 2

    def test_rect_dict_without_rect_key_kept(self):
        """Fields without 'rect' key are kept."""
        f1 = {"page": 0, "source": "UNDERSCORE"}
        result = _deduplicate_fields([f1], iou_threshold=0.5)

        assert len(result) == 1

    def test_adjacent_cross_source_deduplicated(self):
        """Adjacent OPENCV fill-in box + DOTTED underline are the same blank.

        OPENCV bbox (tall fill-in area, bottom-left y) and DOTTED bbox (the
        underline itself) share the same x-range and are vertically adjacent
        (gap ~0-1pt).  They must be deduplicated, keeping OPENCV.
        """
        o = self._field("OPENCV", x=10, y=682, w=96, h=14)
        d = self._field("DOTTED", x=10, y=681, w=96, h=2)
        result = _deduplicate_fields([o, d], iou_threshold=0.5)

        assert len(result) == 1, "adjacent OPENCV+DOTTED must deduplicate"
        assert result[0]["source"] == "OPENCV"

    def test_adjacent_cross_source_priority_respected(self):
        """OPENCV beats DOTTED regardless of input order."""
        o = self._field("OPENCV", x=10, y=682, w=96, h=14)
        d = self._field("DOTTED", x=10, y=681, w=96, h=2)
        result = _deduplicate_fields([d, o], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "OPENCV"

    def test_same_source_adjacent_not_deduplicated(self):
        """Two vertically-adjacent OPENCV blanks are separate fields."""
        o1 = self._field("OPENCV", x=10, y=682, w=96, h=14)
        o2 = self._field("OPENCV", x=12, y=668, w=96, h=14)
        result = _deduplicate_fields([o1, o2], iou_threshold=0.5)

        assert len(result) == 2, "same-source adjacent fields are distinct"

    def test_adjacent_cross_source_without_x_overlap_kept(self):
        """Adjacent but horizontally disjoint cross-source fields stay."""
        o = self._field("OPENCV", x=10, y=682, w=96, h=14)
        d = self._field("DOTTED", x=300, y=681, w=96, h=2)
        result = _deduplicate_fields([o, d], iou_threshold=0.5)

        assert len(result) == 2

    def test_adjacent_cross_source_large_vert_gap_kept(self):
        """Cross-source fields with large vertical gap are distinct."""
        o = self._field("OPENCV", x=10, y=682, w=96, h=14)
        d = self._field("DOTTED", x=10, y=200, w=96, h=2)
        result = _deduplicate_fields([o, d], iou_threshold=0.5)

        assert len(result) == 2

    def test_dotted_source_in_priority_order(self):
        """OPENCV + DOTTED overlapping beyond IoU: one remains, OPENCV."""
        o = self._field("OPENCV", x=10, y=20, w=50, h=10)
        d = self._field("DOTTED", x=10, y=20, w=50, h=10)
        result = _deduplicate_fields([o, d], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "OPENCV"

    def test_dotted_only_field_remains(self):
        """DOTTED-only field on its page: remains."""
        d = self._field("DOTTED", x=10, y=20, w=50, h=2)
        result = _deduplicate_fields([d], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "DOTTED"


class TestUnderscoreVectorDedup:
    """Cross-detector deduplication for UNDERSCORE + VECTOR fields."""

    def _field(
        self,
        source: str,
        x: float = 10,
        y: float = 20,
        w: float = 50,
        h: float = 10,
    ) -> dict:
        return {
            "page": 0,
            "source": source,
            "rect": {"x": x, "y": y, "width": w, "height": h},
            "confidence": 0.9,
        }

    def test_underscore_beats_vector_on_overlap(self):
        """UNDERSCORE + VECTOR overlap: UNDERSCORE wins (higher priority)."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        v = self._field("VECTOR", x=11, y=21, w=48, h=9)
        result = _deduplicate_fields([v, u], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"

    def test_non_overlapping_underscore_and_vector_both_remain(self):
        """Non-overlapping UNDERSCORE + VECTOR: both remain."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        v = self._field("VECTOR", x=200, y=400, w=50, h=10)
        result = _deduplicate_fields([u, v], iou_threshold=0.5)

        assert len(result) == 2

    def test_underscore_and_heuristic_dedup(self):
        """UNDERSCORE + HEURISTIC overlap: UNDERSCORE wins."""
        u = self._field("UNDERSCORE", x=10, y=20, w=50, h=10)
        h = self._field("HEURISTIC", x=10, y=20, w=50, h=10)
        result = _deduplicate_fields([h, u], iou_threshold=0.5)

        assert len(result) == 1
        assert result[0]["source"] == "UNDERSCORE"
