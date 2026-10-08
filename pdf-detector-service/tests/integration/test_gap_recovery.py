"""Regression tests for gap-aware recovery of short answer blanks."""
from __future__ import annotations

import os

import pytest

from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.services.detector_service import DetectorService

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "..", "fixtures")
FIXTURE_PDF = os.path.join(FIXTURES_DIR, "Exercise _20251204_112116_0000.pdf")
UNDERSCORE_FIXTURE = os.path.join(FIXTURES_DIR, "Exercise_20260205_114206_0000.pdf")


@pytest.fixture(scope="module")
def exercise_pdf_bytes() -> bytes:
    if not os.path.exists(FIXTURE_PDF):
        pytest.skip("Exercise _20251204_112116_0000.pdf not found")
    with open(FIXTURE_PDF, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def pipeline_fields(exercise_pdf_bytes) -> list:
    service = DetectorService()
    fields, _ = service.detect_all(exercise_pdf_bytes)
    return fields


@pytest.fixture(scope="module")
def opencv_fields(exercise_pdf_bytes) -> list:
    detector = PdfBlankDetector()
    fields, _ = detector.detect(exercise_pdf_bytes)
    return fields


class TestGapRecoveryRegression:
    """Regression tests for gap-aware recovery."""

    def test_q7_detected(self, opencv_fields):
        """Q7 short blank is recovered through gap-aware recovery."""
        page0 = [f for f in opencv_fields if f.page == 0]
        q7 = [f for f in page0 if 608 <= f.rect.y <= 615]
        assert len(q7) == 1, f"Expected exactly 1 Q7 field, got {len(q7)}"
        assert abs(q7[0].rect.x - 101.8) < 2.0
        assert abs(q7[0].rect.width - 40.8) < 2.0

    def test_q7_between_q6_and_q8(self, opencv_fields):
        """Q7 sits between Q6 and Q8 with normal spacing."""
        page0 = sorted(
            [f for f in opencv_fields if f.page == 0],
            key=lambda f: -f.rect.y,
        )
        q6_idx = None
        q7_idx = None
        q8_idx = None
        for i, f in enumerate(page0):
            if 625 <= f.rect.y <= 628:
                q6_idx = i
            if 610 <= f.rect.y <= 615:
                q7_idx = i
            if 596 <= f.rect.y <= 600:
                q8_idx = i

        assert q6_idx is not None, "Q6 not found"
        assert q7_idx is not None, "Q7 not found"
        assert q8_idx is not None, "Q8 not found"
        assert q6_idx < q7_idx < q8_idx, "Q7 not between Q6 and Q8"

        gap_q6_q7 = page0[q6_idx].rect.y - page0[q7_idx].rect.y
        gap_q7_q8 = page0[q7_idx].rect.y - page0[q8_idx].rect.y
        assert 12 < gap_q6_q7 < 18, f"Q6-Q7 gap {gap_q6_q7:.1f} out of range"
        assert 12 < gap_q7_q8 < 18, f"Q7-Q8 gap {gap_q7_q8:.1f} out of range"

    def test_q11_correct_position(self, opencv_fields):
        """Q11 is at the correct position (not shifted by missing Q7)."""
        page0 = [f for f in opencv_fields if f.page == 0]
        q11 = [f for f in page0 if 554 <= f.rect.y <= 557]
        assert len(q11) == 1, f"Expected exactly 1 Q11 field, got {len(q11)}"
        assert abs(q11[0].rect.x - 212.6) < 2.0, (
            f"Q11 x={q11[0].rect.x:.1f} should be ~212.6"
        )

    def test_q11_not_at_wrong_position(self, opencv_fields):
        """Q11 does NOT use the wrong position (x=173.3, y=542.0 = Q12)."""
        page0 = [f for f in opencv_fields if f.page == 0]
        wrong = [f for f in page0
                 if abs(f.rect.x - 173.3) < 2.0 and abs(f.rect.y - 542.0) < 2.0]
        assert len(wrong) == 1, "Q12 still exists at its own position (correct)"
        q11 = [f for f in page0 if 554 <= f.rect.y <= 557]
        assert q11[0].rect.x != 173.3, "Q11 must not be at Q12's position"

    def test_q16_unchanged(self, opencv_fields):
        """Q16 remains correct after gap recovery."""
        page0 = [f for f in opencv_fields if f.page == 0]
        q16 = [f for f in page0 if 442 <= f.rect.y <= 445]
        assert len(q16) == 1, f"Expected exactly 1 Q16 field, got {len(q16)}"
        assert abs(q16[0].rect.x - 175.7) < 2.0

    def test_no_anomalous_gaps(self, opencv_fields):
        """No gaps > 2x normal spacing remain on page 0."""
        page0 = sorted(
            [f for f in opencv_fields if f.page == 0],
            key=lambda f: -f.rect.y,
        )
        for i in range(1, len(page0)):
            gap = page0[i - 1].rect.y - page0[i].rect.y
            assert gap < 20, (
                f"Anomalous gap {gap:.1f}pt between fields "
                f"[{i-1}] y={page0[i-1].rect.y:.1f} and "
                f"[{i}] y={page0[i].rect.y:.1f}"
            )

    def test_page0_count(self, opencv_fields):
        """Page 0 has 41 fields (40 original + 1 gap-recovered)."""
        page0 = [f for f in opencv_fields if f.page == 0]
        assert len(page0) == 41

    def test_total_count(self, pipeline_fields):
        """Full pipeline produces 51 fields."""
        assert len(pipeline_fields) == 51

    def test_gap_recovery_disabled(self, exercise_pdf_bytes):
        """With gap recovery disabled, Q7 is missing (original behavior)."""
        cfg = DetectorConfig(gap_recovery_enabled=False)
        detector = PdfBlankDetector(cfg)
        fields, _ = detector.detect(exercise_pdf_bytes)
        page0 = [f for f in fields if f.page == 0]
        q7 = [f for f in page0 if 608 <= f.rect.y <= 615]
        assert len(q7) == 0, "Q7 should not be detected without gap recovery"

    def test_decorative_short_lines_not_recovered(self, opencv_fields):
        """Short decorative lines at x>300 are NOT recovered as fields."""
        page0 = [f for f in opencv_fields if f.page == 0]
        decorative = [f for f in page0 if f.rect.x > 300 and f.rect.width < 50]
        assert len(decorative) == 0, (
            f"Found {len(decorative)} decorative lines wrongly recovered"
        )


class TestGapRecoveryConfig:
    """Verify config validation for gap recovery parameters."""

    def test_default_config_valid(self):
        cfg = DetectorConfig()
        assert cfg.gap_recovery_enabled is True
        assert cfg.gap_anomaly_multiplier == 1.5
        assert cfg.gap_recovery_max_length_pt == 80.0

    def test_anomaly_multiplier_must_exceed_1(self):
        with pytest.raises(ValueError, match="gap_anomaly_multiplier"):
            DetectorConfig(gap_anomaly_multiplier=1.0)

    def test_max_length_must_be_positive(self):
        with pytest.raises(ValueError, match="gap_recovery_max_length_pt"):
            DetectorConfig(gap_recovery_max_length_pt=0)

    def test_min_score_range(self):
        with pytest.raises(ValueError, match="gap_recovery_min_score"):
            DetectorConfig(gap_recovery_min_score=1.5)


class TestUnderscoreRegression:
    """Verify underscore detection is unaffected by gap recovery changes."""

    def test_underscore_count_unchanged(self):
        if not os.path.exists(UNDERSCORE_FIXTURE):
            pytest.skip("Exercise_20260205_114206_0000.pdf not found")
        with open(UNDERSCORE_FIXTURE, "rb") as f:
            pdf_bytes = f.read()
        service = DetectorService()
        fields = service.detect_underscore_fields(pdf_bytes)
        assert len(fields) == 51
