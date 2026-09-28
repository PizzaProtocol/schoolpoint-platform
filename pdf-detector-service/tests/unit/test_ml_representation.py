"""Unit tests for the Stage 3.2 TEXT_FIELD representation transformer.

Pure geometry + contract tests (no dataset files, no training).
"""
from __future__ import annotations

from ml.dataset.represent import derive


class TestCurrentUnchanged:
    def test_a_identity(self):
        assert derive("A", [100, 500, 400, 12], 24, 1500, 2000) == [100, 500, 400, 12]


class TestMinHeightDown:
    def test_grows_down_from_line_top(self):
        assert derive("B", [100, 500, 400, 12], 24, 1500, 2000) == [100, 500, 400, 24]

    def test_tall_box_unchanged(self):
        assert derive("B", [100, 500, 400, 40], 24, 1500, 2000) == [100, 500, 400, 40]

    def test_width_preserved(self):
        d = derive("B", [100, 500, 617, 10], 24, 1500, 2000)
        assert d[2] == 617 and d[0] == 100


class TestCentered:
    def test_symmetric_around_center(self):
        # line y..y+12 -> center 506; H=24 -> 494..518
        assert derive("C", [100, 500, 400, 12], 24, 1500, 2000) == [100, 494, 400, 24]

    def test_center_preserved(self):
        d = derive("C", [100, 500, 400, 10], 32, 1500, 2000)
        assert d[1] + d[3] / 2 == 505.0

    def test_tall_box_unchanged(self):
        assert derive("C", [100, 500, 400, 40], 24, 1500, 2000) == [100, 500, 400, 40]


class TestClamping:
    def test_b_clipped_at_bottom(self):
        d = derive("B", [100, 1990, 400, 12], 24, 1500, 2000)
        assert d[1] + d[3] <= 2000

    def test_c_clipped_symmetric(self):
        d = derive("C", [100, 2, 400, 10], 24, 1500, 2000)
        assert d[1] >= 0 and d[1] + d[3] <= 2000

    def test_deterministic(self):
        a = derive("C", [111, 222, 333, 11], 24, 1500, 2000)
        assert derive("C", [111, 222, 333, 11], 24, 1500, 2000) == a


class TestContract:
    def test_formulas_documented(self):
        from ml.dataset.represent import FORMULAS

        assert set(FORMULAS) == {"A", "B", "C"}
        assert all(isinstance(v, str) and v for v in FORMULAS.values())
