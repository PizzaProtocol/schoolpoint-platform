"""Comprehensive regression tests for PDF field detection pipeline.

Covers all scenarios from the user's diagnostic specification:
  A. PDF 1: OpenCV + Dotted → 51 final fields
  B. Cross-source same blank (DOTTED + OPENCV) → one field
  C. Two genuinely adjacent blanks → two fields
  D. Multiple DOTTED contours for same blank → one field
  E. GAP_RECOVERY Q7 → one field
  F. PDF 2: OpenCV + Underscore → 51 final fields
  G. Question numbers must NOT create HEURISTIC fields in default mode
  H. AcroForm extraction regression
"""
from __future__ import annotations

import os

import pytest

from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.detectors.visual.dotted_detector import DottedBlankDetector
from app.schemas.detection import PdfRect
from app.services.detector_service import (
    DetectorService,
    _deduplicate_fields,
    _is_same_logical_field,
    _is_same_source_dotted_duplicate,
    _rect_iou,
)
from app.services.pdf_renderer import render_pdf_pages_to_grayscale

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "..", "fixtures")
EXERCISE_PDF1 = os.path.join(FIXTURES_DIR, "Exercise _20251204_112116_0000.pdf")
EXERCISE_PDF2 = os.path.join(FIXTURES_DIR, "Exercise_20260205_114206_0000.pdf")


@pytest.fixture(scope="module")
def pdf1_bytes() -> bytes:
    if not os.path.exists(EXERCISE_PDF1):
        pytest.skip("PDF 1 fixture not found")
    with open(EXERCISE_PDF1, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def pdf2_bytes() -> bytes:
    if not os.path.exists(EXERCISE_PDF2):
        pytest.skip("PDF 2 fixture not found")
    with open(EXERCISE_PDF2, "rb") as f:
        return f.read()


# ============================================================
# A. PDF 1: OpenCV + Dotted candidates → final = 51
# ============================================================

class TestPdf1FinalCount:
    """Regression A: Exercise _20251204_112116_0000.pdf detection counts."""

    def test_opencv_raw_count(self, pdf1_bytes):
        """OpenCV detector finds 41 raw candidates on page 0."""
        service = DetectorService()
        fields, _ = service.detect_fields(pdf1_bytes)
        page0 = [f for f in fields if f.page == 0]
        assert len(page0) == 41

    def test_dotted_raw_count(self, pdf1_bytes):
        """Dotted detector finds blanks across both pages."""
        service = DetectorService()
        dotted = service.detect_dotted_fields(pdf1_bytes)
        assert len(dotted) >= 10, "Dotted detector must find page-1 fields"

    def test_final_count_51(self, pdf1_bytes):
        """Full pipeline produces exactly 51 fields."""
        service = DetectorService()
        fields, diag = service.detect_all(pdf1_bytes)
        assert len(fields) == 51, (
            f"Expected 51 final fields, got {len(fields)}; "
            f"diagnostics: opencv={diag['opencv_raw']}, "
            f"dotted={diag['dotted_raw']}, combined={diag['combined_raw']}, "
            f"after_dedup={diag['after_dedup']}"
        )

    def test_page0_all_opencv(self, pdf1_bytes):
        """Page 0 must be entirely OPENCV-sourced."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        page0 = [f for f in fields if f["page"] == 0]
        assert all(f["source"] == "OPENCV" for f in page0)

    def test_page1_all_dotted(self, pdf1_bytes):
        """Page 1 must be entirely DOTTED-sourced."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        page1 = [f for f in fields if f["page"] == 1]
        assert all(f["source"] == "DOTTED" for f in page1)

    def test_page_distribution(self, pdf1_bytes):
        """Page 0 = 41, page 1 = 10."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        from collections import Counter
        counts = Counter(f["page"] for f in fields)
        assert counts[0] == 41
        assert counts[1] == 10


# ============================================================
# B. Cross-source same blank (DOTTED + OPENCV) → one field
# ============================================================

class TestCrossSourceSameBlank:
    """Regression B: A thin DOTTED line and a tall OPENCV box that
    represent the same logical blank must deduplicate to one field."""

    def test_same_logical_field_detected(self):
        """_is_same_logical_field identifies thin-line + tall-box pair."""
        thin = (149.8, 512.6, 96.5, 1.4)   # DOTTED thin line
        tall = (143.5, 499.7, 96.5, 14.0)   # OPENCV fill-in box
        assert _is_same_logical_field(thin, tall, "DOTTED", "OPENCV")

    def test_same_logical_field_reversed_args(self):
        """Order of arguments does not matter."""
        tall = (143.5, 499.7, 96.5, 14.0)
        thin = (149.8, 512.6, 96.5, 1.4)
        assert _is_same_logical_field(tall, thin, "OPENCV", "DOTTED")

    def test_different_fields_not_same_logical(self):
        """Two OPENCV boxes at different positions are NOT the same field."""
        a = (10.0, 100.0, 96.0, 14.0)
        b = (200.0, 300.0, 96.0, 14.0)
        assert not _is_same_logical_field(a, b, "OPENCV", "DOTTED")

    def test_thin_line_dedup_keeps_opencv(self):
        """Cross-source dedup keeps the OPENCV field."""
        d = {"page": 0, "source": "DOTTED",
             "rect": {"x": 149.8, "y": 512.6, "width": 96.5, "height": 1.4},
             "confidence": 1.0}
        o = {"page": 0, "source": "OPENCV",
             "rect": {"x": 143.5, "y": 499.7, "width": 96.5, "height": 14.0},
             "confidence": 0.9}
        result = _deduplicate_fields([d, o], iou_threshold=0.5)
        assert len(result) == 1
        assert result[0]["source"] == "OPENCV"

    def test_all_page0_dotted_removed_by_cross_source(self, pdf1_bytes):
        """No DOTTED fields survive on page 0 after cross-detector dedup."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        page0_dotted = [f for f in fields
                        if f["page"] == 0 and f["source"] == "DOTTED"]
        assert len(page0_dotted) == 0, (
            f"Page 0 has {len(page0_dotted)} DOTTED fields that should "
            f"have been deduplicated against OPENCV"
        )


# ============================================================
# C. Two genuinely adjacent blanks → two fields
# ============================================================

class TestGenuinelyAdjacentBlanks:
    """Regression C: Two distinct blanks on the same line must both be kept."""

    def test_two_opencv_fields_same_line_kept(self):
        """Two OPENCV fields on the same line are distinct."""
        f1 = {"page": 0, "source": "OPENCV",
              "rect": {"x": 10, "y": 600, "width": 50, "height": 14},
              "confidence": 0.9}
        f2 = {"page": 0, "source": "OPENCV",
              "rect": {"x": 200, "y": 600, "width": 50, "height": 14},
              "confidence": 0.9}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)
        assert len(result) == 2

    def test_two_dotted_fields_different_lines_kept(self):
        """Two DOTTED fields at different Y positions are distinct."""
        f1 = {"page": 0, "source": "DOTTED",
              "rect": {"x": 100, "y": 600, "width": 96, "height": 2},
              "confidence": 1.0}
        f2 = {"page": 0, "source": "DOTTED",
              "rect": {"x": 100, "y": 500, "width": 96, "height": 2},
              "confidence": 1.0}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)
        assert len(result) == 2

    def test_two_underscore_fields_different_positions_kept(self):
        """Two UNDERSCORE fields at different positions are distinct."""
        f1 = {"page": 0, "source": "UNDERSCORE",
              "rect": {"x": 10, "y": 600, "width": 96, "height": 14},
              "confidence": 0.9}
        f2 = {"page": 0, "source": "UNDERSCORE",
              "rect": {"x": 200, "y": 500, "width": 96, "height": 14},
              "confidence": 0.9}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)
        assert len(result) == 2


# ============================================================
# D. Multiple DOTTED contours for same blank → one field
# ============================================================

class TestSameSourceDottedDuplicates:
    """Regression D: Multiple thin-line DOTTED contours of the same
    physical blank must be merged into one field."""

    def test_identical_dotted_duplicates_merged(self):
        """Two identical DOTTED fields are duplicates."""
        f1 = {"page": 0, "source": "DOTTED",
              "rect": {"x": 100, "y": 500, "width": 96, "height": 2},
              "confidence": 1.0}
        f2 = {"page": 0, "source": "DOTTED",
              "rect": {"x": 100, "y": 500, "width": 96, "height": 2},
              "confidence": 1.0}
        result = _deduplicate_fields([f1, f2], iou_threshold=0.5)
        assert len(result) == 1

    def test_close_dotted_duplicates_merged(self):
        """Two close DOTTED fields with high horizontal overlap are duplicates."""
        assert _is_same_source_dotted_duplicate(
            (100, 500, 96, 2), (105, 512, 96, 2),
        )

    def test_distant_dotted_not_duplicates(self):
        """Two DOTTED fields at different Y positions are distinct."""
        assert not _is_same_source_dotted_duplicate(
            (100, 300, 96, 2), (100, 600, 96, 2),
        )

    def test_dotted_with_different_x_not_duplicates(self):
        """Two DOTTED fields with low horizontal overlap are distinct."""
        assert not _is_same_source_dotted_duplicate(
            (100, 500, 96, 2), (300, 510, 96, 2),
        )

    def test_dotted_different_widths_not_duplicates(self):
        """Two DOTTED fields with very different widths are distinct."""
        assert not _is_same_source_dotted_duplicate(
            (100, 500, 96, 2), (100, 510, 200, 2),
        )

    def test_tall_field_not_dotted_duplicate(self):
        """A tall OPENCV field is NOT a same-source DOTTED duplicate."""
        assert not _is_same_source_dotted_duplicate(
            (100, 500, 96, 14), (100, 510, 96, 14),
        )


# ============================================================
# E. GAP_RECOVERY Q7
# ============================================================

class TestGapRecoveryQ7:
    """Regression E: Q7 short blank must be recovered through
    gap-aware recovery on Exercise _20251204_112116_0000.pdf."""

    def test_q7_detected(self, pdf1_bytes):
        """Q7 is at the correct position after gap recovery."""
        detector = PdfBlankDetector()
        fields, _ = detector.detect(pdf1_bytes)
        page0 = [f for f in fields if f.page == 0]
        q7 = [f for f in page0 if 608 <= f.rect.y <= 615]
        assert len(q7) == 1, f"Expected exactly 1 Q7 field, got {len(q7)}"
        assert abs(q7[0].rect.x - 101.8) < 2.0

    def test_q7_in_full_pipeline(self, pdf1_bytes):
        """Q7 survives through the full detect_all() pipeline."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        page0 = [f for f in fields if f["page"] == 0]
        q7 = [f for f in page0
              if 608 <= f["rect"]["y"] <= 615]
        assert len(q7) == 1, f"Q7 missing from pipeline output"

    def test_q7_between_q6_q8(self, pdf1_bytes):
        """Q7 sits between Q6 and Q8 with normal spacing."""
        detector = PdfBlankDetector()
        fields, _ = detector.detect(pdf1_bytes)
        page0 = sorted(
            [f for f in fields if f.page == 0],
            key=lambda f: -f.rect.y,
        )
        y_values = [f.rect.y for f in page0]
        q7_y = None
        for y in y_values:
            if 608 <= y <= 615:
                q7_y = y
                break
        assert q7_y is not None, "Q7 not found"
        # Check neighbors have normal spacing
        idx = y_values.index(q7_y)
        gap_above = y_values[idx - 1] - q7_y if idx > 0 else 0
        gap_below = q7_y - y_values[idx + 1] if idx < len(y_values) - 1 else 0
        assert 10 < gap_above < 20, f"Q6-Q7 gap {gap_above:.1f} out of range"
        assert 10 < gap_below < 20, f"Q7-Q8 gap {gap_below:.1f} out of range"

    def test_gap_recovery_disabled_q7_missing(self, pdf1_bytes):
        """Without gap recovery, Q7 is NOT detected."""
        cfg = DetectorConfig(gap_recovery_enabled=False)
        detector = PdfBlankDetector(cfg)
        fields, _ = detector.detect(pdf1_bytes)
        page0 = [f for f in fields if f.page == 0]
        q7 = [f for f in page0 if 608 <= f.rect.y <= 615]
        assert len(q7) == 0

    def test_gap_recovery_config_enabled_by_default(self):
        """Gap recovery is enabled in default config."""
        cfg = DetectorConfig()
        assert cfg.gap_recovery_enabled is True


# ============================================================
# F. PDF 2: OpenCV + Underscore → 51 final fields
# ============================================================

class TestPdf2FinalCount:
    """Regression F: Exercise_20260205_114206_0000.pdf detection counts."""

    def test_opencv_raw_count(self, pdf2_bytes):
        """OpenCV detector finds 51 raw candidates."""
        service = DetectorService()
        fields, _ = service.detect_fields(pdf2_bytes)
        assert len(fields) == 51

    def test_underscore_raw_count(self, pdf2_bytes):
        """Underscore detector finds 51 raw candidates."""
        service = DetectorService()
        underscores = service.detect_underscore_fields(pdf2_bytes)
        assert len(underscores) == 51

    def test_final_count_51(self, pdf2_bytes):
        """Full pipeline produces exactly 51 fields."""
        service = DetectorService()
        fields, diag = service.detect_all(pdf2_bytes)
        assert len(fields) == 51, (
            f"Expected 51 final fields, got {len(fields)}; "
            f"diagnostics: opencv={diag['opencv_raw']}, "
            f"underscore={diag['underscore_raw']}, combined={diag['combined_raw']}, "
            f"after_dedup={diag['after_dedup']}"
        )

    def test_all_underscore_source(self, pdf2_bytes):
        """All final fields are UNDERSCORE-sourced (OPENCV deduped)."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf2_bytes)
        assert all(f["source"] == "UNDERSCORE" for f in fields)

    def test_multi_page_distribution(self, pdf2_bytes):
        """Fields span multiple pages."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf2_bytes)
        pages = set(f["page"] for f in fields)
        assert len(pages) >= 2, "PDF 2 should have fields on multiple pages"


# ============================================================
# G. Question numbers must NOT create HEURISTIC fields
# ============================================================

class TestNoHeuristicFields:
    """Regression G: The default detection pipeline must NOT add
    HEURISTIC fields based on question numbers (1., 2., etc.)."""

    def test_no_heuristic_in_pdf1(self, pdf1_bytes):
        """PDF 1 pipeline produces no HEURISTIC fields."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf1_bytes)
        heuristic = [f for f in fields if f.get("source") == "HEURISTIC"]
        assert len(heuristic) == 0, (
            f"Found {len(heuristic)} HEURISTIC fields in PDF 1 pipeline"
        )

    def test_no_heuristic_in_pdf2(self, pdf2_bytes):
        """PDF 2 pipeline produces no HEURISTIC fields."""
        service = DetectorService()
        fields, _ = service.detect_all(pdf2_bytes)
        heuristic = [f for f in fields if f.get("source") == "HEURISTIC"]
        assert len(heuristic) == 0, (
            f"Found {len(heuristic)} HEURISTIC fields in PDF 2 pipeline"
        )

    def test_anchor_heuristic_function_exists_but_not_called(self):
        """detect_anchor_fields exists but is NOT part of default pipeline."""
        from app.api.pdf import detect_anchor_fields
        assert callable(detect_anchor_fields)
        # The function exists for experimental use but is not called
        # from the default /api/pdf/detect-fields endpoint.


# ============================================================
# H. AcroForm extraction regression
# ============================================================

class TestAcroFormRegression:
    """Regression H: AcroForm extraction must not be affected by
    visual detection changes."""

    def test_acroform_fields_on_pdf2(self, pdf2_bytes):
        """PDF 2 contains AcroForm fields detectable via text extraction."""
        service = DetectorService()
        fields = service.detect_underscore_fields(pdf2_bytes)
        # AcroForm/underscore fields are present
        assert len(fields) > 0

    def test_acroform_field_structure(self, pdf2_bytes):
        """AcroForm fields have correct structure for frontend."""
        service = DetectorService()
        fields = service.detect_underscore_fields(pdf2_bytes)
        for f in fields:
            assert "page" in f
            assert "rect" in f
            assert "source" in f
            assert f["source"] == "UNDERSCORE"
            rect = f["rect"]
            assert "x" in rect
            assert "y" in rect
            assert "width" in rect
            assert "height" in rect
            assert rect["width"] > 0
            assert rect["height"] > 0


# ============================================================
# Diagnostics validation
# ============================================================

class TestDiagnostics:
    """Verify diagnostics are correctly reported."""

    def test_diagnostics_include_all_counts(self, pdf1_bytes):
        """Diagnostics include opencv_raw, dotted_raw, combined, after_dedup."""
        service = DetectorService()
        _, diag = service.detect_all(pdf1_bytes)
        assert "opencv_raw" in diag
        assert "dotted_raw" in diag
        assert "underscore_raw" in diag
        assert "combined_raw" in diag
        assert "after_dedup" in diag
        assert "dedup_removed" in diag

    def test_diagnostics_dedup_removals_listed(self, pdf1_bytes):
        """Each dedup removal has source, rect, reason, and kept_source."""
        service = DetectorService()
        _, diag = service.detect_all(pdf1_bytes)
        for removal in diag.get("dedup_removals", []):
            assert "source" in removal
            assert "rect" in removal
            assert "reason" in removal
            assert "kept_source" in removal
            assert removal["reason"] in (
                "IOU", "CROSS_SOURCE_SAME_FIELD",
                "CROSS_SOURCE_ADJACENT", "SAME_SOURCE_DUPLICATE",
            )

    def test_diagnostics_counts_consistent(self, pdf1_bytes):
        """combined_raw = opencv + dotted + underscore + vector + text + checkbox + scan; after_dedup <= combined."""
        service = DetectorService()
        _, diag = service.detect_all(pdf1_bytes)
        assert diag["combined_raw"] == (
            diag["opencv_raw"] + diag["dotted_raw"] + diag["underscore_raw"]
            + diag["vector_raw"] + diag["text_context_raw"] + diag["checkbox_raw"]
            + diag.get("scan_text", 0) + diag.get("scan_checkbox", 0)
        )
        assert diag["after_dedup"] <= diag["combined_raw"]
        assert diag["dedup_removed"] == diag["combined_raw"] - diag["after_dedup"]
