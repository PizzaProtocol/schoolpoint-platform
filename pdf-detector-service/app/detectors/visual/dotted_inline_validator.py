"""DottedInline-specific sequence validation — Phase 1.

Provides validation logic specific to DottedInline profile. This is NOT
relaxed standalone validation — it has its own rules to prevent false
positives from text contamination.

Key principle: DottedInline validates that a candidate is a genuine
dotted sequence appearing inline with text, NOT that it's a "weaker"
version of a standalone blank.
"""
from __future__ import annotations

from dataclasses import dataclass

from app.detector.config import DetectorConfig


@dataclass(frozen=True)
class InlineValidationResult:
    """Result of DottedInline-specific validation."""

    passed: bool
    reason: str = ""
    details: dict | None = None


def validate_inline_sequence(
    dot_count: int,
    width_pt: float,
    height_pt: float,
    h_cv: float,
    gap_cv: float,
    mean_gap_pt: float,
    vert_span_pt: float,
    cfg: DetectorConfig | None = None,
) -> InlineValidationResult:
    """Validate that a candidate is a genuine inline dotted sequence.

    This validation is SPECIFIC to DottedInline profile and prevents
    false positives from text contamination. It checks:

    1. Minimum dot count (can be lower than standalone)
    2. Gap regularity (text has irregular gaps)
    3. Height consistency (text has varied character heights)
    4. Vertical spread (text spans more vertically)
    5. Gap range (dots have consistent gap size)

    Args:
        dot_count: Number of dots in the sequence.
        width_pt: Width in PDF points.
        height_pt: Height in PDF points.
        h_cv: Coefficient of variation of dot heights.
        gap_cv: Coefficient of variation of inter-dot gaps.
        mean_gap_pt: Mean gap between dots in PDF points.
        vert_span_pt: Vertical span of the sequence in PDF points.
        cfg: Detector configuration (uses dotted_* parameters).

    Returns:
        InlineValidationResult with pass/fail and reason.
    """
    if cfg is None:
        cfg = DetectorConfig()

    # 1. Minimum dot count — lower than standalone but still significant
    #    Text typically has 1-3 characters, dotted sequences have 5+
    min_inline_dots = max(5, cfg.dotted_min_dot_count - 3)
    if dot_count < min_inline_dots:
        return InlineValidationResult(
            passed=False,
            reason=f"dot_count={dot_count} < min_inline={min_inline_dots}",
            details={"min_inline_dots": min_inline_dots},
        )

    # 2. Gap regularity — text has very irregular gaps, dots are regular
    #    Inline sequences can be slightly less regular than standalone
    max_inline_gap_cv = cfg.dotted_max_gap_cv * 1.2  # 20% tolerance
    if gap_cv > max_inline_gap_cv:
        return InlineValidationResult(
            passed=False,
            reason=f"gap_cv={gap_cv:.3f} > max_inline={max_inline_gap_cv:.3f}",
            details={"max_inline_gap_cv": max_inline_gap_cv},
        )

    # 3. Height consistency — text has varied character heights
    #    Inline sequences should still be relatively consistent
    max_inline_h_cv = cfg.dotted_max_component_h_cv * 1.3  # 30% tolerance
    if h_cv > max_inline_h_cv:
        return InlineValidationResult(
            passed=False,
            reason=f"h_cv={h_cv:.3f} > max_inline_h_cv={max_inline_h_cv:.3f}",
            details={"max_inline_h_cv": max_inline_h_cv},
        )

    # 4. Vertical spread — text spans more vertically
    #    Inline sequences should be compact vertically
    max_inline_vert_span = cfg.dotted_max_component_vert_span_pt * 1.5
    if vert_span_pt > max_inline_vert_span:
        return InlineValidationResult(
            passed=False,
            reason=f"vert_span={vert_span_pt:.1f}pt > max_inline={max_inline_vert_span:.1f}pt",
            details={"max_inline_vert_span": max_inline_vert_span},
        )

    # 5. Gap range — dots have consistent gap size
    #    Text gaps vary widely (word spacing vs character spacing)
    min_inline_gap = cfg.dotted_min_gap_pt * 0.5  # Allow smaller gaps for inline
    max_inline_gap = cfg.dotted_max_gap_pt * 1.5  # Allow larger gaps for inline
    if mean_gap_pt < min_inline_gap:
        return InlineValidationResult(
            passed=False,
            reason=f"mean_gap={mean_gap_pt:.1f}pt < min_inline={min_inline_gap:.1f}pt",
            details={"min_inline_gap": min_inline_gap},
        )
    if mean_gap_pt > max_inline_gap:
        return InlineValidationResult(
            passed=False,
            reason=f"mean_gap={mean_gap_pt:.1f}pt > max_inline={max_inline_gap:.1f}pt",
            details={"max_inline_gap": max_inline_gap},
        )

    # 6. Width check — inline sequences should have reasonable width
    #    Too short might be punctuation, too long might be standalone
    min_inline_width = 30.0  # Minimum width in pt
    max_inline_width = 400.0  # Maximum width in pt (wider = standalone)
    if width_pt < min_inline_width:
        return InlineValidationResult(
            passed=False,
            reason=f"width={width_pt:.1f}pt < min_inline={min_inline_width}pt",
            details={"min_inline_width": min_inline_width},
        )
    if width_pt > max_inline_width:
        return InlineValidationResult(
            passed=False,
            reason=f"width={width_pt:.1f}pt > max_inline={max_inline_width}pt",
            details={"max_inline_width": max_inline_width},
        )

    # All checks passed
    return InlineValidationResult(
        passed=True,
        reason="all_inline_checks_passed",
        details={
            "dot_count": dot_count,
            "width_pt": width_pt,
            "height_pt": height_pt,
            "h_cv": h_cv,
            "gap_cv": gap_cv,
            "mean_gap_pt": mean_gap_pt,
            "vert_span_pt": vert_span_pt,
        },
    )


def is_text_contamination_risk(
    h_cv: float,
    gap_cv: float,
    vert_span_pt: float,
    height_pt: float,
) -> bool:
    """Check if a candidate has high risk of text contamination.

    This is a heuristic check used to flag candidates that might be
    text rather than genuine dotted sequences. Used for diagnostic
    purposes and can be used to further filter inline candidates.

    Args:
        h_cv: Coefficient of variation of dot heights.
        gap_cv: Coefficient of variation of inter-dot gaps.
        vert_span_pt: Vertical span in PDF points.
        height_pt: Height in PDF points.

    Returns:
        True if high risk of text contamination.
    """
    # High height variation suggests text
    if h_cv > 0.4:
        return True

    # Very irregular gaps suggest text
    if gap_cv > 2.5:
        return True

    # Large vertical span relative to height suggests text
    if height_pt > 0 and vert_span_pt / height_pt > 3.0:
        return True

    return False
