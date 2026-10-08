"""Unit tests for DottedBlankDetector."""
from __future__ import annotations

import numpy as np
import pytest

from app.detector.config import DetectorConfig
from app.detectors.visual.dotted_detector import DottedBlankDetector


def _make_gray(h: int = 200, w: int = 600) -> np.ndarray:
    """Create a blank white grayscale image."""
    return np.full((h, w), 255, dtype=np.uint8)


def _draw_dot(gray: np.ndarray, cx: int, cy: int, radius: int = 2) -> None:
    """Draw a filled circle (dot) on the image."""
    y0 = max(0, cy - radius)
    y1 = min(gray.shape[0], cy + radius + 1)
    x0 = max(0, cx - radius)
    x1 = min(gray.shape[1], cx + radius + 1)
    gray[y0:y1, x0:x1] = 0


def _draw_dots_sequence(
    gray: np.ndarray,
    y: int,
    x_start: int,
    count: int,
    spacing: int = 10,
    radius: int = 2,
) -> None:
    """Draw a regular sequence of dots."""
    for i in range(count):
        cx = x_start + i * spacing
        _draw_dot(gray, cx, y, radius)


def _make_config(**overrides) -> DetectorConfig:
    """Create a DetectorConfig with relaxed defaults for unit tests."""
    defaults: dict = dict(
        dotted_min_dot_count=5,
        dotted_min_span_pt=30.0,
        dotted_min_gap_pt=1.0,
        dotted_max_gap_pt=50.0,
        dotted_max_gap_cv=2.0,
        dotted_y_tolerance_pt=3.0,
        dotted_max_dot_width_pt=10.0,
        dotted_max_dot_height_pt=10.0,
        dotted_max_dot_area_px=300,
        dotted_merge_max_gap_pt=50.0,
        dotted_min_clearance_pt=0.0,
        max_clearance_scan_pt=24.0,
        clearance_dark_pixel_threshold=200,
        clearance_row_density_threshold=0.05,
        max_clearance_dark_pixel_density=0.35,
        adaptive_block_size=15,
        adaptive_c=8,
        dpi=150,
    )
    defaults.update(overrides)
    return DetectorConfig(**defaults)


class TestRegularDottedSequence:
    def test_basic_detection(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=15, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        b = blanks[0]
        assert b.page == 0
        assert b.type == "DOTTED_BLANK"
        assert b.source == "DOTTED"
        assert b.length == 15

    def test_bbox_covers_all_dots(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=100, count=10, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        b = blanks[0].bbox
        # x should start near first dot, end near last dot
        assert b.x < 55  # 100px / 2.08 scale ≈ 48pt
        assert b.width > 40  # 90px span / 2.08 ≈ 43pt


class TestSlightlyIrregularSpacing:
    def test_irregular_within_cv_limit(self):
        gray = _make_gray()
        # Regular spacing ~10px but with jitter
        np.random.seed(42)
        y = 50
        for i in range(15):
            cx = 50 + i * 10 + np.random.randint(-2, 3)
            _draw_dot(gray, cx, y, 2)
        cfg = _make_config(dotted_max_gap_cv=1.5)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1

    def test_highly_irregular_rejected(self):
        gray = _make_gray()
        # Random positions — not a real sequence
        np.random.seed(99)
        y = 50
        for _ in range(15):
            cx = np.random.randint(50, 550)
            _draw_dot(gray, cx, y, 2)
        cfg = _make_config(dotted_max_gap_cv=0.5)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestMultipleYPositions:
    def test_two_sequences_different_y(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=30, x_start=50, count=12, spacing=10)
        _draw_dots_sequence(gray, y=100, x_start=80, count=12, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 2
        ys = sorted(b.bbox.y for b in blanks)
        assert ys[0] < ys[1]


class TestFragmentMerging:
    def test_two_fragments_same_y_merged(self):
        gray = _make_gray()
        # First fragment: dots at x=50..100
        _draw_dots_sequence(gray, y=50, x_start=50, count=6, spacing=10)
        # Gap (no dots at x=110..150)
        # Second fragment: dots at x=160..210
        _draw_dots_sequence(gray, y=50, x_start=160, count=6, spacing=10)
        cfg = _make_config(dotted_merge_max_gap_pt=50.0)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        assert blanks[0].length == 12

    def test_two_fragments_different_y_not_merged(self):
        gray = _make_gray()
        # 20px apart in image (~10pt) — well outside merge tolerance
        _draw_dots_sequence(gray, y=30, x_start=50, count=10, spacing=10)
        _draw_dots_sequence(gray, y=50, x_start=200, count=10, spacing=10)
        cfg = _make_config(dotted_merge_max_gap_pt=50.0, dotted_y_tolerance_pt=3.0)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 2


class TestInsufficientDotCount:
    def test_too_few_dots_rejected(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=3, spacing=10)
        cfg = _make_config(dotted_min_dot_count=5)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestInsufficientSpan:
    def test_short_sequence_rejected(self):
        gray = _make_gray()
        # 10 dots but very close together — total span < min_span_pt
        _draw_dots_sequence(gray, y=50, x_start=50, count=10, spacing=3)
        cfg = _make_config(dotted_min_span_pt=50.0)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestIrregularRandomDots:
    def test_random_dots_no_sequence(self):
        gray = _make_gray()
        # Scatter dots randomly — should not form a valid sequence
        np.random.seed(123)
        for _ in range(30):
            cx = np.random.randint(10, 590)
            cy = np.random.randint(10, 190)
            _draw_dot(gray, cx, cy, 2)
        cfg = _make_config(dotted_max_gap_cv=0.8)
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        # Random dots should not form valid sequences
        assert len(blanks) == 0


class TestTextLikeComponentsRejected:
    def test_large_components_not_dots(self):
        gray = _make_gray()
        # Draw a large rectangle (simulating text character)
        gray[40:60, 50:70] = 0  # 20x20 block — too big for dot
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestHorizontalCoordinateCalculation:
    def test_x_conversion(self):
        gray = _make_gray()
        # Draw dots at pixel x=100, 110, 120, 130, 140, 150, 160, 170, 180, 190
        # At scale=2.08, x_pt = pixel_x / 2.08
        _draw_dots_sequence(gray, y=50, x_start=100, count=10, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        b = blanks[0].bbox
        scale = cfg.scale
        # Tolerance accounts for dot radius (2px) added to bbox edges
        assert abs(b.x - 100 / scale) < 3.0
        assert abs(b.width - (190 - 100) / scale) < 3.0


class TestPdfYCoordinateConversion:
    def test_y_in_pymupdf_coords(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=10, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        b = blanks[0].bbox
        # y should be positive (top-left origin)
        assert b.y > 0
        # y + height should be within page
        assert b.y + b.height <= 96.0


class TestBBoxCoversCompleteSequence:
    def test_bbox_tight_fit(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=100, count=8, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        b = blanks[0].bbox
        # Height should be small (just the dot diameter)
        assert b.height < 8.0
        # Width should cover all dots
        assert b.width > 30.0


class TestPageNumberPreserved:
    def test_page_number_passed_through(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=10, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=3, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        assert blanks[0].page == 3


class TestEmptyImage:
    def test_no_dots_no_blanks(self):
        gray = _make_gray()
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestDefaultConfig:
    def test_default_config_instantiation(self):
        det = DottedBlankDetector()
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=20, spacing=10)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert isinstance(blanks, list)


class TestDottedInlineShortSequences:
    """Short dotted runs in text / table cells detected via DottedInline."""

    def test_short_inline_sequence_detected(self):
        # 6 dots, span 53px = 25.4pt: too short for the standalone path
        # (min_span 30pt) but valid for the inline path (min_span 25pt).
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=6, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        assert blanks[0].length == 6
        assert blanks[0].profile == "DOTTED_INLINE"

    def test_adjacent_text_fragment_does_not_break_inline(self):
        # A tall text-like box sits right next to the dots (within the
        # split gap). The component-height outlier filter must strip it.
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=6, spacing=10)
        gray[43:57, 115:135] = 0  # 14px tall "text" box at x=115..135
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 1
        assert blanks[0].length == 6

    def test_inline_too_few_dots_rejected(self):
        gray = _make_gray()
        _draw_dots_sequence(gray, y=50, x_start=50, count=3, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0

    def test_inline_highly_irregular_rejected(self):
        gray = _make_gray()
        y = 50
        # Highly irregular spacing: alternating tight clusters and wide gaps
        # ensures no sub-sequence passes the gap CV check.
        irregular_x = [60, 64, 150, 155, 280, 286, 350, 355, 420, 425, 500, 510]
        for cx in irregular_x:
            _draw_dot(gray, cx, y, 2)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0


class TestInlineTextEmbeddedVeto:
    """DOTTED_INLINE must not fire on glyph fragments inside text rows.

    Dot-like runs surrounded by dense ink are glyph parts (i-dots with
    stems below, punctuation/diacritics in a text row), not fill-in blanks.
    True inline blanks sit in sparse cells/slots (one-sided label context
    is tolerated).
    """

    def test_letter_fragments_in_text_row_rejected(self):
        # 10 crude 'i' glyphs: uniform dots chaining into a run, wide stems
        # below making the neighborhood dense. Pre-fix this emitted a
        # DOTTED_INLINE phantom (len 10); the veto must suppress it.
        gray = _make_gray()
        for i in range(10):
            x = 50 + i * 9
            gray[44:48, x:x + 4] = 0    # i-dot (chains into a run)
            gray[52:68, x:x + 5] = 0    # i-stem (dense neighborhood)
        cfg = _make_config()
        blanks = DottedBlankDetector(cfg).detect(
            gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0,
        )
        assert all(b.profile != "DOTTED_INLINE" for b in blanks)

    def test_isolated_dots_with_label_context_kept(self):
        # Same dots in a sparse slot with a label box on the left (the
        # fixture pattern: text on one side, empty cell on the other).
        gray = _make_gray()
        gray[40:58, 20:44] = 0  # label block, left of the dots
        _draw_dots_sequence(gray, y=46, x_start=60, count=6, spacing=10)
        cfg = _make_config()
        blanks = DottedBlankDetector(cfg).detect(
            gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0,
        )
        assert len(blanks) == 1
        assert blanks[0].profile == "DOTTED_INLINE"

    def test_veto_threshold_validates(self):
        cfg = _make_config(dotted_inline_max_neighborhood_density=0.12)
        assert cfg.dotted_inline_max_neighborhood_density == 0.12
        with pytest.raises(ValueError, match="neighborhood_density"):
            _make_config(dotted_inline_max_neighborhood_density=1.5)


class TestDottedStructuralRuleExclusion:
    """Page-wide dotted rules are structural, not fill-in blanks."""

    def test_full_width_dotted_rule_excluded(self):
        gray = _make_gray()
        # 30 dots spanning 290px = 139pt with page_w=288pt: wider than the
        # 30% structural width ratio (86.4pt) -> excluded.
        _draw_dots_sequence(gray, y=80, x_start=50, count=30, spacing=10)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0

    def test_rule_row_inline_fragments_excluded(self):
        # A dotted rule made of tight 8-dot clusters separated by wide gaps
        # (a wide gap breaks the inline split, so fragments otherwise pass
        # inline validation). The rule row must suppress every fragment.
        gray = _make_gray()
        for x_start in (50, 160, 270, 380, 490):
            _draw_dots_sequence(gray, y=70, x_start=x_start, count=8, spacing=8)
        cfg = _make_config()
        det = DottedBlankDetector(cfg)
        blanks = det.detect(gray, page_num=0, page_w_pt=288.0, page_h_pt=96.0)
        assert len(blanks) == 0
