from __future__ import annotations

import os

import pytest

from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.detector.geometry import find_line_contours
from app.detector.scoring import (
    clearance_score,
    combined_score,
    isolation_score,
    isolation_score_worksheet,
    length_score,
)

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")


@pytest.fixture
def simple_underline_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "simple_underline.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def multi_line_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "multi_line.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def no_lines_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "no_lines.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def table_grid_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "table_grid_sample.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def golden_10_fields_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "golden_10_fields.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def t_junction_left_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "t_junction_left.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def t_junction_right_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "t_junction_right.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def cross_plus_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "cross_plus.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def exercise_realistic_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "exercise_realistic.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def multi_page_benchmark_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "multi_page_benchmark.pdf")
    with open(path, "rb") as f:
        return f.read()


class TestDetectorConfig:
    def test_scale_property(self):
        cfg = DetectorConfig(dpi=150)
        assert abs(cfg.scale - 150 / 72.0) < 1e-9

    def test_scale_default(self):
        cfg = DetectorConfig()
        assert abs(cfg.scale - 150 / 72.0) < 1e-9

    def test_config_values_match_spec(self):
        cfg = DetectorConfig()
        assert cfg.dpi == 150
        assert cfg.adaptive_block_size == 15
        assert cfg.adaptive_c == 8
        assert cfg.min_line_length_pt == 30.0
        assert cfg.confidence_threshold == 0.70
        assert cfg.score_weight_length == 0.35
        assert cfg.score_weight_space == 0.40
        assert cfg.score_weight_isolation == 0.25


class TestScoringLengthScore:
    def test_at_optimal(self):
        assert length_score(100.0, 100.0, 100.0) == 1.0

    def test_at_optimal_minus_range(self):
        assert length_score(0.0, 100.0, 100.0) == 0.0

    def test_at_optimal_plus_range(self):
        assert length_score(200.0, 100.0, 100.0) == 0.0

    def test_at_optimal_minus_half_range(self):
        assert abs(length_score(50.0, 100.0, 100.0) - 0.5) < 1e-9

    def test_at_optimal_plus_half_range(self):
        assert abs(length_score(150.0, 100.0, 100.0) - 0.5) < 1e-9

    def test_beyond_range_below(self):
        assert length_score(-50.0, 100.0, 100.0) == 0.0

    def test_beyond_range_above(self):
        assert length_score(250.0, 100.0, 100.0) == 0.0

    def test_zero_range_raises(self):
        with pytest.raises(ValueError, match="range_pt must be > 0"):
            length_score(100.0, 100.0, 0.0)

    def test_negative_range_raises(self):
        with pytest.raises(ValueError, match="range_pt must be > 0"):
            length_score(100.0, 100.0, -10.0)

    def test_symmetry(self):
        left = length_score(80.0, 100.0, 100.0)
        right = length_score(120.0, 100.0, 100.0)
        assert abs(left - right) < 1e-9


class TestScoringClearanceScore:
    def test_below_min(self):
        assert clearance_score(7.0, 14.0, 20.0) == 0.0

    def test_at_min(self):
        assert clearance_score(14.0, 14.0, 20.0) == 0.0

    def test_between_min_max(self):
        assert abs(clearance_score(17.0, 14.0, 20.0) - 0.5) < 1e-9

    def test_at_max(self):
        assert clearance_score(20.0, 14.0, 20.0) == 1.0

    def test_above_max(self):
        assert clearance_score(25.0, 14.0, 20.0) == 1.0

    def test_zero_clearance(self):
        assert clearance_score(0.0, 14.0, 20.0) == 0.0

    def test_min_equals_max_at_value(self):
        with pytest.raises(ValueError, match="optimal_clearance_pt must be greater"):
            clearance_score(14.0, 14.0, 14.0)

    def test_min_equals_max_below_value(self):
        with pytest.raises(ValueError, match="optimal_clearance_pt must be greater"):
            clearance_score(10.0, 14.0, 14.0)


class TestScoringIsolationScore:
    def test_t_junction_always_zero(self):
        assert isolation_score(True, 0, 1) == 0.0

    def test_t_junction_with_no_neighbors(self):
        assert isolation_score(True, 0, 0) == 0.0

    def test_zero_neighbors_max_one(self):
        assert isolation_score(False, 0, 1) == 1.0

    def test_one_neighbor_max_one(self):
        assert abs(isolation_score(False, 1, 1) - 0.5) < 1e-9

    def test_two_neighbors_max_one(self):
        assert isolation_score(False, 2, 1) == 0.0

    def test_zero_neighbors_max_zero(self):
        assert isolation_score(False, 0, 0) == 1.0

    def test_one_neighbor_max_zero(self):
        assert isolation_score(False, 1, 0) == 0.0

    def test_zero_neighbors_max_two(self):
        assert isolation_score(False, 0, 2) == 1.0

    def test_one_neighbor_max_two(self):
        expected = 1.0 - 1.0 / 3.0
        assert abs(isolation_score(False, 1, 2) - expected) < 1e-9

    def test_two_neighbors_max_two(self):
        expected = 1.0 - 2.0 / 3.0
        assert abs(isolation_score(False, 2, 2) - expected) < 1e-9

    def test_three_neighbors_max_two(self):
        assert isolation_score(False, 3, 2) == 0.0


class TestScoringCombinedScore:
    def test_all_ones(self):
        assert abs(combined_score(1.0, 1.0, 1.0, 0.35, 0.40, 0.25) - 1.0) < 1e-9

    def test_all_zeros(self):
        assert combined_score(0.0, 0.0, 0.0, 0.35, 0.40, 0.25) == 0.0

    def test_weighted_average(self):
        result = combined_score(1.0, 0.5, 0.0, 0.35, 0.40, 0.25)
        expected = 1.0 * 0.35 + 0.5 * 0.40 + 0.0 * 0.25
        assert abs(result - expected) < 1e-9

    def test_clamped_above_one(self):
        assert combined_score(1.0, 1.0, 1.0, 0.50, 0.50, 0.50) == 1.0

    def test_clamped_below_zero(self):
        assert combined_score(0.0, 0.0, 0.0, 0.35, 0.40, 0.25) == 0.0


class TestPdfBlankDetector:
    def test_simple_underline_detected(self, simple_underline_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(simple_underline_pdf)

        assert len(fields) >= 1
        assert diagnostics.processing_time_ms > 0

        field = fields[0]
        assert field.page == 0
        assert field.rect.width > 0
        assert field.rect.height > 0
        assert 0 <= field.confidence <= 1

    def test_multi_line_detected(self, multi_line_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(multi_line_pdf)

        assert len(fields) >= 1
        pages = {f.page for f in fields}
        assert 0 in pages

    def test_no_lines_no_fields(self, no_lines_pdf: bytes):
        detector = PdfBlankDetector()
        fields, _ = detector.detect(no_lines_pdf)

        assert len(fields) == 0

    def test_diagnostics_candidates_present(self, multi_line_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(multi_line_pdf)

        assert diagnostics.total_candidates > 0
        assert len(diagnostics.candidates) > 0

    def test_calculate_input_height_in_range(self):
        detector = PdfBlankDetector()
        h = detector.calculate_input_height(18.0, is_inline=False)
        assert detector.cfg.standalone_min_input_height_pt <= h <= detector.cfg.standalone_max_input_height_pt

    def test_calculate_input_height_clamped_min(self):
        detector = PdfBlankDetector()
        h = detector.calculate_input_height(5.0, is_inline=False)
        assert h == detector.cfg.standalone_min_input_height_pt

    def test_calculate_input_height_clamped_max(self):
        detector = PdfBlankDetector()
        h = detector.calculate_input_height(50.0, is_inline=False)
        assert h == detector.cfg.standalone_max_input_height_pt

    def test_calculate_input_height_inline(self):
        detector = PdfBlankDetector()
        h = detector.calculate_input_height(12.0, is_inline=True)
        assert detector.cfg.inline_min_input_height_pt <= h <= detector.cfg.inline_max_input_height_pt

    def test_custom_config(self):
        cfg = DetectorConfig(dpi=300, confidence_threshold=0.5)
        detector = PdfBlankDetector(cfg)
        assert detector.cfg.dpi == 300
        assert detector.cfg.scale == 300 / 72.0


class TestGeometry:
    def test_find_line_contours_returns_masks(self):
        import numpy as np

        from app.detector.geometry import find_line_contours

        img = np.full((200, 400), 255, dtype=np.uint8)
        img[100:102, 50:350] = 0

        h, v = find_line_contours(img, adaptive_block_size=15, adaptive_c=8, v_kernel_len=15, h_min_len_px=15)
        assert h.shape == img.shape
        assert v.shape == img.shape
        assert h.dtype == np.uint8

    def test_extract_candidates_finds_line(self):
        import numpy as np

        from app.detector.geometry import extract_candidates, find_line_contours

        img = np.full((200, 600), 255, dtype=np.uint8)
        img[100:102, 50:400] = 0

        h, v = find_line_contours(img, adaptive_block_size=15, adaptive_c=8, v_kernel_len=15, h_min_len_px=15)
        candidates = extract_candidates(
            h, v, scale=150 / 72.0,
            page_w_pt=595, page_h_pt=842,
            min_length_pt=30.0,
            max_width_ratio=0.68,
            min_aspect_ratio=6.0,
            margin_ratio=0.04,
        )

        assert len(candidates) >= 1
        cand = candidates[0]
        assert cand["wpx"] > 0
        assert cand["hpx"] > 0

    def test_extract_candidates_rejects_glyph_cavities(self):
        """Tiny square contours (letter holes 'o'/'a'/'u'/'e', ~5-10px) must
        be rejected even with loose length/aspect thresholds, while thin
        strokes of any length still pass (no unconditional min-height: real
        strokes are 1-3pt thin, see Raw Thickness Gate in blank_detector).
        """
        import cv2
        import numpy as np

        from app.detector.geometry import extract_candidates

        scale = 150 / 72.0
        mask = np.zeros((200, 600), dtype=np.uint8)
        # cavity 10x8px, aspect 1.25: passes the loose length/aspect gates
        # below, so only the cavity gate can reject it.
        cv2.rectangle(mask, (50, 50), (59, 57), 255, -1)    # cavity 10x8px
        cv2.rectangle(mask, (50, 120), (70, 123), 255, -1)  # sliver 21x4px (tiny but elongated)
        cv2.rectangle(mask, (50, 150), (200, 153), 255, -1)  # line 151x4px
        candidates = extract_candidates(
            mask, np.zeros_like(mask), scale=scale,
            page_w_pt=600 / scale, page_h_pt=200 / scale,
            min_length_pt=2.0,  # loose on purpose: only the cavity gate may reject
            max_width_ratio=0.95,
            min_aspect_ratio=1.0,
            margin_ratio=0.0,
        )
        widths = sorted(c["wpx"] for c in candidates)
        assert widths == [21, 151], f"cavity must be gone, strokes kept: {widths}"


class TestTJunctionDetection:
    """Tests for T-junction detection: horizontal line with vertical crossing at endpoints."""

    def test_left_endpoint_t_junction(self, t_junction_left_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(t_junction_left_pdf)

        assert len(diagnostics.candidates) >= 1
        cand = diagnostics.candidates[0]
        assert cand.score > 0

    def test_right_endpoint_t_junction(self, t_junction_right_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(t_junction_right_pdf)

        assert len(diagnostics.candidates) >= 1
        cand = diagnostics.candidates[0]
        assert cand.score > 0

    def test_cross_not_t_junction(self, cross_plus_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(cross_plus_pdf)

        assert len(diagnostics.candidates) >= 1
        cand = diagnostics.candidates[0]
        assert cand.score > 0

    def test_t_junction_lower_score_than_isolated(
        self, simple_underline_pdf: bytes, t_junction_left_pdf: bytes,
    ):
        detector = PdfBlankDetector()
        _, diagnostics_isolated = detector.detect(simple_underline_pdf)

        detector_t = PdfBlankDetector()
        _, diagnostics_t_left = detector_t.detect(t_junction_left_pdf)

        assert len(diagnostics_isolated.candidates) >= 1
        assert len(diagnostics_t_left.candidates) >= 1

        score_isolated = diagnostics_isolated.candidates[0].score
        score_t = diagnostics_t_left.candidates[0].score

        assert score_isolated >= score_t


class TestGoldenFixture:
    """Golden fixture test: exactly 10 underline fields."""

    def test_golden_10_fields_detected(self, golden_10_fields_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(golden_10_fields_pdf)

        assert len(fields) == 10
        assert diagnostics.processing_time_ms > 0

        for i, field in enumerate(fields):
            assert field.page == 0
            assert field.rect.width > 0
            assert field.rect.height > 0
            assert 0 <= field.confidence <= 1


class TestNegativeFixture:
    """Negative fixture: table grid should not produce many fields."""

    def test_table_grid_few_fields(self, table_grid_pdf: bytes):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(table_grid_pdf)

        assert len(fields) < 4
        assert diagnostics.total_candidates > 0

    def test_table_grid_zero_false_fields(self, table_grid_pdf: bytes):
        detector = PdfBlankDetector()
        fields, _ = detector.detect(table_grid_pdf)

        assert len(fields) == 0


class TestCoordinateAccuracy:
    """Coordinate accuracy test: detected fields should match known line positions."""

    def test_exercise_fields_at_known_positions(
        self, exercise_realistic_pdf: bytes,
    ):
        detector = PdfBlankDetector()
        fields, diagnostics = detector.detect(exercise_realistic_pdf)

        assert len(fields) == 10

        expected_x = 100.0
        expected_width = 100.0
        tolerance_pt = 1.5

        for i, field in enumerate(fields):
            assert abs(field.rect.x - expected_x) < tolerance_pt, (
                f"Field {i}: x={field.rect.x}, expected ~{expected_x}"
            )
            assert abs(field.rect.width - expected_width) < tolerance_pt, (
                f"Field {i}: width={field.rect.width}, expected ~{expected_width}"
            )
            assert field.rect.height > 0
            assert field.rect.height <= detector.cfg.standalone_max_input_height_pt

    def test_fields_sorted_top_to_bottom(
        self, exercise_realistic_pdf: bytes,
    ):
        detector = PdfBlankDetector()
        fields, _ = detector.detect(exercise_realistic_pdf)

        assert len(fields) == 10
        for i in range(len(fields) - 1):
            assert fields[i].rect.y > fields[i + 1].rect.y, (
                f"Fields not sorted: field {i} y={fields[i].rect.y} <= field {i+1} y={fields[i+1].rect.y}"
            )


class TestBenchmark:
    """Benchmark test: detection should complete within SLA for multi-page PDF."""

    def test_multi_page_within_sla(self, multi_page_benchmark_pdf: bytes):
        import time

        detector = PdfBlankDetector()
        t0 = time.perf_counter()
        fields, diagnostics = detector.detect(multi_page_benchmark_pdf)
        elapsed_ms = (time.perf_counter() - t0) * 1000

        assert diagnostics.processing_time_ms > 0
        assert elapsed_ms < 800, f"Benchmark failed: {elapsed_ms:.1f}ms > 800ms"

        assert len(fields) == 40


class TestTJunctionUnit:
    """Unit tests for _has_true_t_junctions() on synthetic images."""

    def _make_detector(self) -> PdfBlankDetector:
        return PdfBlankDetector()

    def test_t_junction_detected_in_image(self):
        import numpy as np

        detector = self._make_detector()
        img = np.full((200, 400), 255, dtype=np.uint8)
        img[100:102, 50:350] = 0
        img[80:120, 48:52] = 0

        horizontal, vertical = find_line_contours(
            img,
            adaptive_block_size=detector.cfg.adaptive_block_size,
            adaptive_c=detector.cfg.adaptive_c,
            v_kernel_len=max(1, int(round(detector.cfg.vertical_min_line_len_pt * detector.cfg.scale))),
            h_min_len_px=max(1, int(round(detector.cfg.min_line_length_pt * detector.cfg.scale))),
        )

        result = detector._has_true_t_junctions(
            horizontal, vertical,
            x=50, y=100, w=300, h=2,
            img_w=400, img_h=200,
        )
        assert result is True

    def test_no_t_junction_isolated_line(self):
        import numpy as np

        detector = self._make_detector()
        img = np.full((200, 400), 255, dtype=np.uint8)
        img[100:102, 50:350] = 0

        horizontal, vertical = find_line_contours(
            img,
            adaptive_block_size=detector.cfg.adaptive_block_size,
            adaptive_c=detector.cfg.adaptive_c,
            v_kernel_len=max(1, int(round(detector.cfg.vertical_min_line_len_pt * detector.cfg.scale))),
            h_min_len_px=max(1, int(round(detector.cfg.min_line_length_pt * detector.cfg.scale))),
        )

        result = detector._has_true_t_junctions(
            horizontal, vertical,
            x=50, y=100, w=300, h=2,
            img_w=400, img_h=200,
        )
        assert result is False

    def test_cross_midpoint_not_t_junction(self):
        import numpy as np

        detector = self._make_detector()
        img = np.full((200, 400), 255, dtype=np.uint8)
        img[100:102, 50:350] = 0
        img[80:120, 198:202] = 0

        horizontal, vertical = find_line_contours(
            img,
            adaptive_block_size=detector.cfg.adaptive_block_size,
            adaptive_c=detector.cfg.adaptive_c,
            v_kernel_len=max(1, int(round(detector.cfg.vertical_min_line_len_pt * detector.cfg.scale))),
            h_min_len_px=max(1, int(round(detector.cfg.min_line_length_pt * detector.cfg.scale))),
        )

        result_left = detector._has_true_t_junctions(
            horizontal, vertical,
            x=50, y=100, w=50, h=2,
            img_w=400, img_h=200,
        )
        assert result_left is False

        result_right = detector._has_true_t_junctions(
            horizontal, vertical,
            x=300, y=100, w=50, h=2,
            img_w=400, img_h=200,
        )
        assert result_right is False


class TestScoringClearanceScoreSeparated:
    """Tests for clearance_score with separated scoring_min vs physical gate."""

    def test_below_scoring_min(self):
        assert clearance_score(5.0, 8.0, 15.5) == 0.0

    def test_at_scoring_min(self):
        assert clearance_score(8.0, 8.0, 15.5) == 0.0

    def test_between_scoring_min_and_optimal(self):
        assert abs(clearance_score(12.0, 8.0, 15.5) - 0.5333) < 0.01

    def test_at_optimal(self):
        assert clearance_score(15.5, 8.0, 15.5) == 1.0

    def test_above_optimal(self):
        assert clearance_score(24.0, 8.0, 15.5) == 1.0

    def test_worksheet_clearance_gets_partial_score(self):
        ws_clearance = 13.0
        score = clearance_score(ws_clearance, 8.0, 15.5)
        assert score > 0.0
        assert score < 1.0

    def test_scoring_min_below_gate_is_valid(self):
        scoring_min = 8.0
        optimal = 15.5
        assert scoring_min < optimal
        assert clearance_score(10.0, scoring_min, optimal) > 0.0


class TestIsolationScoreWorksheet:
    """Tests for isolation_score_worksheet spacing-regularity model."""

    def test_t_junction_always_zero(self):
        assert isolation_score_worksheet(True, 2, 14.0, 14.0, 4.0, 0.5) == 0.0

    def test_zero_neighbors(self):
        assert isolation_score_worksheet(False, 0, 0.0, 14.0, 4.0, 0.5) == 1.0

    def test_regular_worksheet_stack(self):
        score = isolation_score_worksheet(
            False, 2, 13.9, 14.0, 4.0, 0.5,
        )
        assert score == 1.0

    def test_regular_worksheet_gap_within_tolerance(self):
        score = isolation_score_worksheet(
            False, 1, 16.0, 14.0, 4.0, 0.5,
        )
        assert score == 1.0

    def test_abnormally_small_gap_rejected(self):
        score = isolation_score_worksheet(
            False, 3, 4.0, 14.0, 4.0, 0.5,
        )
        assert score == 0.0

    def test_fragment_with_zero_gap_rejected(self):
        score = isolation_score_worksheet(
            False, 1, 0.5, 14.0, 4.0, 0.5,
        )
        assert score == 0.0

    def test_irregular_spacing_decays(self):
        score = isolation_score_worksheet(
            False, 1, 25.0, 14.0, 4.0, 0.5,
        )
        assert 0.0 < score < 1.0

    def test_very_large_gap_rejected(self):
        score = isolation_score_worksheet(
            False, 1, 40.0, 14.0, 4.0, 0.5,
        )
        assert score == 0.0

    def test_single_neighbor_at_expected_height(self):
        score = isolation_score_worksheet(
            False, 1, 14.0, 14.0, 4.0, 0.5,
        )
        assert score == 1.0


class TestWorksheetIsolationIntegration:
    """Integration tests: worksheet stack detection on real PDFs."""

    def test_worksheet_blank_not_penalized(self):
        from app.detector.config import DetectorConfig
        from app.detector.blank_detector import PdfBlankDetector

        cfg = DetectorConfig()
        detector = PdfBlankDetector(cfg)

        fixtures_dir = os.path.join(os.path.dirname(__file__), "fixtures")
        path = os.path.join(fixtures_dir, "Exercise _20251204_112116_0000.pdf")
        with open(path, "rb") as f:
            pdf_bytes = f.read()

        fields, diagnostics = detector.detect(pdf_bytes)

        main_cands = [c for c in diagnostics.candidates
                      if c.rect.width >= 80 and c.profile == "STANDALONE"]
        assert len(main_cands) >= 35

        for c in main_cands:
            if c.clearance_pt >= cfg.standalone_min_clearance_gate_pt:
                assert c.isolation_score > 0.0, (
                    f"Worksheet blank at y={c.rect.y:.1f} should not have iso=0"
                )

    def test_isolated_blank_still_accepted(self):
        from app.detector.blank_detector import PdfBlankDetector

        detector = PdfBlankDetector()
        fixtures_dir = os.path.join(os.path.dirname(__file__), "fixtures")
        path = os.path.join(fixtures_dir, "simple_underline.pdf")
        with open(path, "rb") as f:
            pdf_bytes = f.read()

        fields, diagnostics = detector.detect(pdf_bytes)
        assert len(fields) >= 1
        cand = diagnostics.candidates[0]
        assert cand.isolation_score == 1.0
        assert cand.parallel_neighbors_count == 0
