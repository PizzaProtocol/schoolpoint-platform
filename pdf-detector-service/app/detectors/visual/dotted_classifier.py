"""Dotted blank profile classification — Phase 1.

Pure classification layer: determines WHAT type of candidate each dotted
sequence represents, without modifying any detection thresholds or
validation logic.

Architecture:
    raw dotted candidate
            ↓
    structural exclusion
            ↓
    profile classification
            ↓
    DOTTED_STANDALONE
    or
    DOTTED_INLINE

This module is intentionally isolated from detection thresholds.
Classification uses candidate characteristics and spatial context,
not document-specific rules.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class DottedProfile(Enum):
    """Profile classification for dotted blank candidates."""

    DOTTED_STANDALONE = "DOTTED_STANDALONE"
    """Wide standalone dotted blanks — answer fields appearing below
    question text, isolated on their line."""

    DOTTED_INLINE = "DOTTED_INLINE"
    """Narrower or thinner dotted blanks appearing inline with text,
    within sentences, or as part of a larger structural context."""

    STRUCTURAL_EXCLUDED = "STRUCTURAL_EXCLUDED"
    """Candidates identified as structural elements (table lines,
    separators, borders) rather than fill-in blanks."""


@dataclass(frozen=True)
class ClassificationContext:
    """Context information for profile classification.

    Provides spatial and structural context around a candidate to enable
    informed profile assignment. All coordinates in PDF points.
    """

    page_width_pt: float
    page_height_pt: float
    scale: float

    # Structural regions detected on the page
    structural_y_ranges: list[tuple[float, float]] = field(default_factory=list)
    """Y ranges [y_start, y_end] of structural regions (table lines,
    separators, borders) that should exclude candidates."""

    # Text line positions (approximate y centers)
    text_line_y_positions: list[float] = field(default_factory=list)
    """Approximate y positions of text lines on the page. Used to
    determine if a candidate is inline with text."""

    # Adjacent candidates (for context)
    candidate_y_positions: list[float] = field(default_factory=list)
    """Y positions of all candidates on the page, for proximity analysis."""


@dataclass(frozen=True)
class ClassificationResult:
    """Result of profile classification."""

    profile: DottedProfile
    confidence: float  # 0.0 to 1.0
    reasons: list[str] = field(default_factory=list)
    """Human-readable explanation of why this profile was selected."""

    # Feature scores used in classification
    width_score: float = 0.0
    height_score: float = 0.0
    clearance_score: float = 0.0
    isolation_score: float = 0.0
    text_proximity_score: float = 0.0


def is_structural_exclusion(
    y_min_pt: float,
    y_max_pt: float,
    context: ClassificationContext,
    exclusion_margin_pt: float = 2.0,
) -> bool:
    """Check if candidate falls within a structural exclusion region.

    Structural regions are horizontal lines, table borders, or separators
    that are NOT fill-in blanks.

    Args:
        y_min_pt: Top of candidate bbox in PDF points.
        y_max_pt: Bottom of candidate bbox in PDF points.
        context: Page context with structural regions.
        exclusion_margin_pt: Margin around structural regions for exclusion.

    Returns:
        True if candidate should be excluded as structural.
    """
    for sy_start, sy_end in context.structural_y_ranges:
        # Check if candidate overlaps with structural region
        overlap_start = max(y_min_pt, sy_start - exclusion_margin_pt)
        overlap_end = min(y_max_pt, sy_end + exclusion_margin_pt)
        if overlap_start < overlap_end:
            return True
    return False


def compute_text_proximity_score(
    y_center_pt: float,
    context: ClassificationContext,
    proximity_threshold_pt: float = 5.0,
) -> float:
    """Compute how close the candidate is to a text line.

    Returns a score from 0.0 (far from text) to 1.0 (on a text line).
    Higher scores indicate the candidate is likely inline with text.
    """
    if not context.text_line_y_positions:
        return 0.0

    min_distance = float("inf")
    for text_y in context.text_line_y_positions:
        dist = abs(y_center_pt - text_y)
        min_distance = min(min_distance, dist)

    if min_distance <= proximity_threshold_pt:
        return 1.0
    elif min_distance <= proximity_threshold_pt * 3:
        return 1.0 - (min_distance / (proximity_threshold_pt * 3))
    else:
        return 0.0


def compute_isolation_score(
    y_center_pt: float,
    candidate_height_pt: float,
    context: ClassificationContext,
    search_window_pt: float = 20.0,
) -> float:
    """Compute how isolated the candidate is from other candidates.

    Returns a score from 0.0 (crowded) to 1.0 (isolated).
    Higher scores indicate standalone candidates.
    """
    if not context.candidate_y_positions:
        return 1.0

    neighbors = 0
    for other_y in context.candidate_y_positions:
        dist = abs(y_center_pt - other_y)
        if 0 < dist <= search_window_pt:
            neighbors += 1

    if neighbors == 0:
        return 1.0
    elif neighbors == 1:
        return 0.7
    elif neighbors == 2:
        return 0.4
    else:
        return 0.1


def classify_candidate(
    width_pt: float,
    height_pt: float,
    y_center_pt: float,
    dot_count: int,
    h_cv: float,
    gap_cv: float,
    vert_span_pt: float,
    context: ClassificationContext,
) -> ClassificationResult:
    """Classify a dotted blank candidate into a profile.

    This is the main classification function. It uses multiple factors
    to determine the profile:

    - Width (not sole determinant)
    - Height (thin vs normal)
    - Dot count and regularity
    - Vertical spread
    - Text proximity
    - Isolation from other candidates
    - Structural exclusion

    Args:
        width_pt: Width of the candidate in PDF points.
        height_pt: Height of the candidate in PDF points.
        y_center_pt: Vertical center of candidate in PDF points.
        dot_count: Number of dots in the sequence.
        h_cv: Coefficient of variation of dot heights.
        gap_cv: Coefficient of variation of inter-dot gaps.
        vert_span_pt: Vertical span of the sequence in PDF points.
        context: Page context for spatial analysis.

    Returns:
        ClassificationResult with profile, confidence, and reasons.
    """
    reasons: list[str] = []
    width_score = 0.0
    height_score = 0.0
    clearance_score = 0.0
    isolation_score = 0.0
    text_proximity_score = 0.0

    # 1. Structural exclusion check
    if is_structural_exclusion(
        y_center_pt - height_pt / 2,
        y_center_pt + height_pt / 2,
        context,
    ):
        reasons.append("structural_exclusion: candidate in structural region")
        return ClassificationResult(
            profile=DottedProfile.STRUCTURAL_EXCLUDED,
            confidence=0.9,
            reasons=reasons,
        )

    # 2. Height analysis — thin candidates are strong inline signal
    is_thin = height_pt < 5.0
    if is_thin:
        height_score = 1.0
        reasons.append(f"height_inline: {height_pt:.1f}pt < 5.0pt")
    else:
        height_score = 0.0
        reasons.append(f"height_normal: {height_pt:.1f}pt >= 5.0pt")

    # 3. Width analysis — contributes but doesn't determine
    if width_pt >= 300.0:
        width_score = 0.9
        reasons.append(f"width_wide: {width_pt:.1f}pt >= 300pt")
    elif width_pt >= 200.0:
        width_score = 0.7
        reasons.append(f"width_medium: {width_pt:.1f}pt [200..300)pt")
    elif width_pt >= 120.0:
        width_score = 0.5
        reasons.append(f"width_narrow: {width_pt:.1f}pt [120..200)pt")
    else:
        width_score = 0.3
        reasons.append(f"width_short: {width_pt:.1f}pt < 120pt")

    # 4. Text proximity — inline candidates are near text
    text_proximity_score = compute_text_proximity_score(y_center_pt, context)
    if text_proximity_score > 0.5:
        reasons.append(f"text_proximity: {text_proximity_score:.2f} (near text line)")
    else:
        reasons.append(f"text_proximity: {text_proximity_score:.2f} (isolated from text)")

    # 5. Isolation — standalone candidates are isolated
    isolation_score = compute_isolation_score(y_center_pt, height_pt, context)
    if isolation_score > 0.7:
        reasons.append(f"isolation: {isolation_score:.2f} (isolated)")
    else:
        reasons.append(f"isolation: {isolation_score:.2f} (near other candidates)")

    # 6. Sequence regularity — high h_cv suggests text contamination
    is_irregular = h_cv > 0.3 or gap_cv > 2.0
    if is_irregular:
        reasons.append(f"regularity: h_cv={h_cv:.3f}, gap_cv={gap_cv:.3f} (irregular)")

    # 7. Classification decision
    # Priority: thin → inline, wide + isolated → standalone, otherwise → inline
    inline_signals = 0
    standalone_signals = 0

    # Height is strongest signal
    if is_thin:
        inline_signals += 3
    else:
        standalone_signals += 2

    # Width contributes
    if width_score >= 0.7:
        standalone_signals += 2
    elif width_score <= 0.5:
        inline_signals += 1

    # Text proximity
    if text_proximity_score > 0.5:
        inline_signals += 2
    else:
        standalone_signals += 1

    # Isolation
    if isolation_score > 0.7:
        standalone_signals += 2
    else:
        inline_signals += 1

    # Irregularity pushes toward inline (safer)
    if is_irregular:
        inline_signals += 1

    total_signals = inline_signals + standalone_signals
    if total_signals == 0:
        total_signals = 1

    if inline_signals > standalone_signals:
        profile = DottedProfile.DOTTED_INLINE
        confidence = inline_signals / total_signals
        reasons.append(f"decision: INLINE (signals: inline={inline_signals}, standalone={standalone_signals})")
    else:
        profile = DottedProfile.DOTTED_STANDALONE
        confidence = standalone_signals / total_signals
        reasons.append(f"decision: STANDALONE (signals: inline={inline_signals}, standalone={standalone_signals})")

    return ClassificationResult(
        profile=profile,
        confidence=round(confidence, 2),
        reasons=reasons,
        width_score=round(width_score, 2),
        height_score=round(height_score, 2),
        clearance_score=round(clearance_score, 2),
        isolation_score=round(isolation_score, 2),
        text_proximity_score=round(text_proximity_score, 2),
    )
