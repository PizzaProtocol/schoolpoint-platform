from __future__ import annotations


def length_score(
    line_len_pt: float,
    optimal_len_pt: float,
    range_pt: float,
) -> float:
    """Calculate normalized score for line length (S_len in [0.0, 1.0]).

    Contract:
        - range_pt is the RADIUS of tolerance around optimal, not the full span.
        - score = 1.0 - |line_len_pt - optimal_len_pt| / range_pt
        - Peak (1.0) at line_len_pt == optimal_len_pt.
        - Linear decay to 0.0 at distance == range_pt.
        - 0.0 for any distance >= range_pt (clamped).
        - Requires range_pt > 0; raises ValueError otherwise.
    """
    if range_pt <= 0:
        raise ValueError(f"range_pt must be > 0, got {range_pt}")
    distance = abs(line_len_pt - optimal_len_pt)
    score = 1.0 - (distance / range_pt)
    return max(0.0, min(1.0, score))


def clearance_score(
    clearance_pt: float,
    scoring_min_pt: float,
    optimal_clearance_pt: float,
) -> float:
    """Calculate normalized adequacy score for vertical whitespace clearance (S_space in [0.0, 1.0]).

    The scoring minimum is SEPARATE from the physical eligibility gate.
    A line may pass the physical gate but still have space_score = 0.0 if
    its clearance is below scoring_min_pt.

    Contract:
        - clearance < scoring_min_pt: 0.0 (below scoring range)
        - clearance >= optimal_clearance_pt: 1.0 (fully optimal space)
        - linear interpolation between scoring_min_pt and optimal_clearance_pt.
        - scoring_min_pt must be > 0 and < optimal_clearance_pt.
    """
    if scoring_min_pt <= 0:
        raise ValueError("scoring_min_pt must be > 0")
    if optimal_clearance_pt <= scoring_min_pt:
        raise ValueError("optimal_clearance_pt must be greater than scoring_min_pt")

    if clearance_pt < scoring_min_pt:
        return 0.0
    if clearance_pt >= optimal_clearance_pt:
        return 1.0

    return (clearance_pt - scoring_min_pt) / (optimal_clearance_pt - scoring_min_pt)


def isolation_score(
    has_t_junction: bool,
    parallel_neighbors_count: int,
    max_allowed_neighbors: int,
) -> float:
    """Calculate normalized score for field isolation (S_iso in [0.0, 1.0]).

    Contract:
        - T-junction → 0.0 (table cell, never an input field).
        - parallel_neighbors_count > max_allowed → 0.0 (dense grid / lined paper).
        - max_allowed <= 0 and count > 0 → 0.0.
        - 0 neighbors → 1.0 (fully isolated).
        - For count in [1, max_allowed]:
          score = 1.0 - count / (max_allowed + 1)
          This means a single allowed neighbor scores 0.5 (not 0.0),
          reflecting that one parallel line is tolerable but not ideal.
    """
    if has_t_junction:
        return 0.0
    if parallel_neighbors_count > max_allowed_neighbors:
        return 0.0
    if max_allowed_neighbors <= 0:
        return 1.0 if parallel_neighbors_count == 0 else 0.0

    return 1.0 - (parallel_neighbors_count / (max_allowed_neighbors + 1))


def isolation_score_worksheet(
    has_t_junction: bool,
    parallel_neighbors_count: int,
    nearest_neighbor_gap_pt: float,
    expected_row_height_pt: float,
    row_height_tolerance_pt: float,
    min_spacing_ratio: float,
) -> float:
    """Calculate isolation score that distinguishes worksheet stacks from fragments/grids.

    This function replaces the simple neighbor-count model with spacing-regularity
    analysis.  It recognizes three distinct visual patterns:

    1. ISOLATED: 0 neighbors → score 1.0
    2. WORKSHEET STACK: 1+ neighbors at regular, expected intervals → score 1.0
    3. DENSE GRID / FRAGMENT: neighbors at abnormally small or irregular intervals → 0.0
    4. T-JUNCTION: table cell context → 0.0

    Args:
        has_t_junction: Whether the candidate has a T-junction (table context).
        parallel_neighbors_count: Number of qualifying parallel neighbors.
        nearest_neighbor_gap_pt: Vertical gap (pt) to the closest parallel neighbor.
            Pass 0.0 when parallel_neighbors_count == 0.
        expected_row_height_pt: Typical inter-line spacing for worksheet blanks.
        row_height_tolerance_pt: Allowed deviation from expected spacing.
        min_spacing_ratio: If gap < expected * this ratio → dense grid pattern.

    Returns:
        Score in [0.0, 1.0].
    """
    if has_t_junction:
        return 0.0

    if parallel_neighbors_count == 0:
        return 1.0

    min_gap_pt = expected_row_height_pt * min_spacing_ratio
    if nearest_neighbor_gap_pt < min_gap_pt:
        return 0.0

    upper_bound = expected_row_height_pt + row_height_tolerance_pt
    if nearest_neighbor_gap_pt <= upper_bound:
        return 1.0

    decay_start = upper_bound
    decay_end = upper_bound + expected_row_height_pt
    if nearest_neighbor_gap_pt >= decay_end:
        return 0.0

    return 1.0 - (nearest_neighbor_gap_pt - decay_start) / (decay_end - decay_start)


def combined_score(
    s_len: float,
    s_space: float,
    s_iso: float,
    w_len: float,
    w_space: float,
    w_iso: float,
) -> float:
    """Calculate final weighted confidence score C in [0.0, 1.0].

    Contract:
        - C = s_len * w_len + s_space * w_space + s_iso * w_iso
        - Result clamped to [0.0, 1.0].
        - Caller (DetectorConfig) guarantees w_* >= 0 and sum(w_*) == 1.0.
          This function does NOT validate weights — it is a pure mathematical operator.
    """
    total = (s_len * w_len) + (s_space * w_space) + (s_iso * w_iso)
    return max(0.0, min(1.0, total))
