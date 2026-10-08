"""Logical Field Grouping — Phase 6.

Groups vertically stacked physical candidates that represent a single
multi-line answer area into one logical field.

This is NOT a detector and NOT fusion. Detectors answer "where is a
physical line?", fusion answers "do two detector outputs describe the same
physical line?", grouping answers "do several distinct physical lines belong
to one logical input?".

Example:
  ____________________________________________
  ____________________________________________
  ____________________________________________
  → three physical HORIZONTAL_LINE candidates
  → one logical field covering the bounding box of all three.

Universal, document-agnostic, configurable via DetectorConfig.
"""
from __future__ import annotations

import math
from typing import Any

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect


def _horiz_overlap(a: PdfRect, b: PdfRect) -> float:
    ax1, ax2 = a.x, a.x + a.width
    bx1, bx2 = b.x, b.x + b.width
    inter = max(0.0, min(ax2, bx2) - max(ax1, bx1))
    min_w = min(a.width, b.width)
    return inter / min_w if min_w > 0 else 0.0


def _vert_gap(a: PdfRect, b: PdfRect) -> float:
    """Positive gap if disjoint vertically, 0 if overlapping, negative if overlapping."""
    # a,b in bottom-left origin. Gap = separation, not overlap.
    a_bottom = a.y
    a_top = a.y + a.height
    b_bottom = b.y
    b_top = b.y + b.height
    if a_top <= b_bottom:
        return b_bottom - a_top
    if b_top <= a_bottom:
        return a_bottom - b_top
    return 0.0  # overlap


def _width_ratio(a: PdfRect, b: PdfRect) -> float:
    return min(a.width, b.width) / max(a.width, b.width) if max(a.width, b.width) > 0 else 0.0


def _x_offset(a: PdfRect, b: PdfRect) -> float:
    return abs(a.x - b.x)


def _is_stackable_pair(a: PdfFieldCandidate, b: PdfFieldCandidate, cfg: DetectorConfig) -> bool:
    """Whether two candidates could be adjacent lines of one logical group.

    Two-tier gap model:
      normal  gap ≤ max_vert_gap_pt  → normal alignment thresholds
      extended gap ≤ extended_max     → stricter alignment (high overlap, tight offset, tight width)
    Regularity (CV / max_ratio) is checked at group level, not here; this function
    only decides if the pair *could* be adjacent lines.
    """
    if a.pageIndex != b.pageIndex:
        return False
    gap = _vert_gap(a.rect, b.rect)
    if gap < cfg.logical_grouping_min_vert_gap_pt:
        return False

    is_normal = gap <= cfg.logical_grouping_max_vert_gap_pt
    is_extended = not is_normal and gap <= cfg.logical_grouping_extended_max_vert_gap_pt
    if not (is_normal or is_extended):
        return False

    # Choose thresholds by tier
    if is_extended:
        # Extended gaps (e.g. 41.8pt) allowed only with very strong alignment
        if _horiz_overlap(a.rect, b.rect) < cfg.logical_grouping_extended_horiz_overlap_ratio:
            return False
        if _x_offset(a.rect, b.rect) > cfg.logical_grouping_extended_max_horiz_offset_pt:
            return False
        if _width_ratio(a.rect, b.rect) < (1.0 - cfg.logical_grouping_extended_width_tolerance):
            return False
    else:
        if _horiz_overlap(a.rect, b.rect) < cfg.logical_grouping_horiz_overlap_ratio:
            return False
        if _x_offset(a.rect, b.rect) > cfg.logical_grouping_max_horiz_offset_pt:
            return False
        if _width_ratio(a.rect, b.rect) < (1.0 - cfg.logical_grouping_width_tolerance):
            return False

    # Heights must be thin lines (avoid merging tall boxes)
    if a.rect.height > 25 or b.rect.height > 25:
        return False
    # CandidateType should be compatible (don't merge DOTTED with unrelated?), but for now
    # treat HORIZONTAL_LINE family as stackable; DOTTED/TEXT etc also thin lines.
    return True


def _group_for_page(cands: list[PdfFieldCandidate], cfg: DetectorConfig) -> list[list[PdfFieldCandidate]]:
    """Single-link vertical stack clustering for one page.

    Sort by y (bottom to top), then greedily build groups where each
    consecutive pair is stackable. Groups are maximal contiguous stacks.
    """
    if len(cands) <= 1:
        return [[c] for c in cands] if cands else []

    sorted_cands = sorted(cands, key=lambda c: (c.rect.y, c.rect.x))

    groups: list[list[PdfFieldCandidate]] = []
    current: list[PdfFieldCandidate] = [sorted_cands[0]]

    for cand in sorted_cands[1:]:
        prev = current[-1]
        if _is_stackable_pair(prev, cand, cfg):
            current.append(cand)
        else:
            groups.append(current)
            current = [cand]
    groups.append(current)

    # Post-filter: validate gap uniformity, size, height, and extended-gap policy
    validated: list[list[PdfFieldCandidate]] = []
    for g in groups:
        if len(g) < cfg.logical_grouping_min_group_size:
            for c in g:
                validated.append([c])
            continue
        gaps = []
        for i in range(1, len(g)):
            gaps.append(_vert_gap(g[i-1].rect, g[i].rect))
        if not gaps:
            validated.append(g)
            continue
        mean_gap = sum(gaps) / len(gaps)
        if mean_gap <= 0:
            for c in g:
                validated.append([c])
            continue
        # Extended gaps (sparse stacks) are only allowed for groups where regularity can be verified.
        # For 2-element groups we cannot verify regularity, so require normal gaps only.
        has_extended = any(gp > cfg.logical_grouping_max_vert_gap_pt for gp in gaps)
        if has_extended and len(g) < 3:
            for c in g:
                validated.append([c])
            continue
        # For multi-gap groups, require uniform spacing; extended gaps already have stricter pair alignment,
        # but we also enforce CV and max/min ratio to reject irregular stacks (e.g. 20,45).
        var = sum((x - mean_gap) ** 2 for x in gaps) / len(gaps)
        std = math.sqrt(var)
        cv = std / mean_gap if mean_gap > 0 else 999
        if cv > cfg.logical_grouping_max_gap_cv:
            for c in g:
                validated.append([c])
            continue
        if max(gaps) > min(gaps) * cfg.logical_grouping_max_gap_ratio and len(gaps) > 1:
            for c in g:
                validated.append([c])
            continue
        if len(g) > cfg.logical_grouping_max_group_size:
            for c in g:
                validated.append([c])
            continue
        total_h = max(c.rect.y + c.rect.height for c in g) - min(c.rect.y for c in g)
        if total_h > cfg.logical_grouping_max_group_height_pt:
            for c in g:
                validated.append([c])
            continue
        validated.append(g)

    return validated


def _merge_group(group: list[PdfFieldCandidate], cfg: DetectorConfig) -> PdfFieldCandidate:
    """Merge a validated stack into one logical candidate (bounding box)."""
    if len(group) == 1:
        return group[0]

    # Deterministic sort already done; compute bounding box
    min_x = min(c.rect.x for c in group)
    min_y = min(c.rect.y for c in group)
    max_x = max(c.rect.x + c.rect.width for c in group)
    max_y = max(c.rect.y + c.rect.height for c in group)
    width = max_x - min_x
    height = max_y - min_y

    # Clamp tiny floating errors
    min_x = round(min_x, 2)
    min_y = round(min_y, 2)
    width = round(width, 2)
    height = round(height, 2)

    # Sources union, confidence max, type generic
    sources = sorted({s for c in group for s in c.sources})
    confidence = max(c.confidence for c in group)

    # Merge metadata
    metadata: dict[str, Any] = {
        "logical_group": True,
        "group_size": len(group),
        "group_gaps_pt": [round(_vert_gap(group[i-1].rect, group[i].rect), 2) for i in range(1, len(group))],
        "group_source": "LOGICAL_GROUPING",
        "original_rects": [
            {"pageIndex": c.pageIndex, "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height}, "sources": c.sources}
            for c in group
        ],
    }
    # Preserve one representative candidateType (most common)
    from collections import Counter
    ctype = Counter(c.candidateType for c in group).most_common(1)[0][0]

    rect = PdfRect(x=min_x, y=min_y, width=width, height=height)
    return PdfFieldCandidate(
        pageIndex=group[0].pageIndex,
        rect=rect,
        candidateType=ctype,
        sources=sources,
        confidence=confidence,
        metadata=metadata,
    )


def group_logical_fields(
    candidates: list[PdfFieldCandidate],
    cfg: DetectorConfig | None = None,
    page_dimensions: dict[int, tuple[float, float]] | None = None,
) -> list[PdfFieldCandidate]:
    """Group physical candidates into logical fields.

    Args:
        candidates: Fused/deduped physical candidates (already in canonical coords).
        cfg: Config with grouping thresholds. Uses defaults if None.
        page_dimensions: Optional page sizes for clamping grouped rects.

    Returns:
        List of logical candidates. Singletons pass through unchanged.
        Groups of N stacked lines become 1 logical candidate with bounding box.
        Deterministic and idempotent for already-grouped input when flag is set.

    Notes:
        - Grouping is per-page, never across pages.
        - Requires at least min_group_size stacked lines with uniform gaps.
        - Horizontal alignment (overlap + offset + width ratio) prevents
          merging side-by-side inline blanks.
    """
    if cfg is None:
        cfg = DetectorConfig()
    if not cfg.logical_grouping_enabled:
        return candidates
    if not candidates:
        return []

    # Group-by-page then cluster
    by_page: dict[int, list[PdfFieldCandidate]] = {}
    for c in candidates:
        by_page.setdefault(c.pageIndex, []).append(c)

    result: list[PdfFieldCandidate] = []
    for page_idx in sorted(by_page.keys()):
        page_cands = by_page[page_idx]
        groups = _group_for_page(page_cands, cfg)
        for g in groups:
            merged = _merge_group(g, cfg)
            # Clamp to page if dimensions known (protect tall grouped box)
            if page_dimensions and page_idx in page_dimensions and len(g) > 1:
                pw, ph = page_dimensions[page_idx]
                # Simple clamp: keep inside page, shrink if needed
                if merged.rect.x + merged.rect.width > pw:
                    merged.rect.width = round(pw - merged.rect.x, 2)
                if merged.rect.y + merged.rect.height > ph:
                    merged.rect.height = round(ph - merged.rect.y, 2)
                merged.rect.x = max(0.0, min(merged.rect.x, pw - merged.rect.width))
                merged.rect.y = max(0.0, min(merged.rect.y, ph - merged.rect.height))
            result.append(merged)

    # Deterministic sort
    result_sorted = sorted(result, key=lambda c: (c.pageIndex, c.rect.y, c.rect.x))
    return result_sorted
