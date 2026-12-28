"""Candidate Fusion / Deduplication / Validation — Phase 4.

Fusion is NOT a detector. It works only on the list of candidates
from previous layers (OpenCV, Vector, TextContext). It merges
geometrically similar, semantically compatible candidates into a single
fused candidate with provenance.

Thresholds are configurable via DetectorConfig, no magic numbers in
algorithm, no document-specific logic.
"""
from __future__ import annotations

import math
from typing import Any

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect


# Semantic compatibility matrix — which candidateTypes may be fused.
# Phase 4 keeps it permissive; future phases can tighten.
# Phase 8: CHECKBOX is isolated — must NOT fuse with line blanks.
_COMPATIBLE: dict[str, set[str]] = {
    "HORIZONTAL_LINE": {"HORIZONTAL_LINE", "VECTOR_LINE", "INLINE_BLANK"},
    "VECTOR_LINE": {"HORIZONTAL_LINE", "VECTOR_LINE", "INLINE_BLANK"},
    "INLINE_BLANK": {"HORIZONTAL_LINE", "VECTOR_LINE", "INLINE_BLANK", "DOTTED", "HORIZONTAL_LINE"},
    "DOTTED": {"INLINE_BLANK", "DOTTED"},
    "CHECKBOX": {"CHECKBOX"},
    "TABLE_CELL": {"TABLE_CELL"},
    "BRACKET_BLANK": {"BRACKET_BLANK"},
    "INSERTION_POINT": {"INSERTION_POINT"},
    "UNKNOWN": {"HORIZONTAL_LINE", "VECTOR_LINE", "INLINE_BLANK", "DOTTED", "UNKNOWN"},
}

_E4_HEURISTIC_TYPES = frozenset({"TABLE_CELL", "BRACKET_BLANK", "INSERTION_POINT"})


def _overlap_min_ratio(a: PdfRect, b: PdfRect) -> float:
    """Intersection area divided by the smaller rect area."""
    ix0 = max(a.x, b.x)
    iy0 = max(a.y, b.y)
    ix1 = min(a.x + a.width, b.x + b.width)
    iy1 = min(a.y + a.height, b.y + b.height)
    iw = max(0.0, ix1 - ix0)
    ih = max(0.0, iy1 - iy0)
    inter = iw * ih
    if inter <= 0.0:
        return 0.0
    min_area = min(a.width * a.height, b.width * b.height)
    return inter / min_area if min_area > 0 else 0.0


def _is_compatible(a_type: str, b_type: str) -> bool:
    sa = _COMPATIBLE.get(a_type, _COMPATIBLE["UNKNOWN"])
    sb = _COMPATIBLE.get(b_type, _COMPATIBLE["UNKNOWN"])
    # Compatible if either considers the other compatible (symmetric check)
    return b_type in sa or a_type in sb


def _rect_iou(a: PdfRect, b: PdfRect) -> float:
    ax, ay, aw, ah = a.x, a.y, a.width, a.height
    bx, by, bw, bh = b.x, b.y, b.width, b.height
    inter_x1 = max(ax, bx)
    inter_y1 = max(ay, by)
    inter_x2 = min(ax + aw, bx + bw)
    inter_y2 = min(ay + ah, by + bh)
    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter = inter_w * inter_h
    if inter <= 0:
        return 0.0
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


def _center_distance(a: PdfRect, b: PdfRect) -> float:
    axc = a.x + a.width / 2
    ayc = a.y + a.height / 2
    bxc = b.x + b.width / 2
    byc = b.y + b.height / 2
    return math.hypot(axc - bxc, ayc - byc)


def _width_diff_ratio(a: PdfRect, b: PdfRect) -> float:
    return abs(a.width - b.width) / max(a.width, b.width) if max(a.width, b.width) > 0 else 1.0


def _height_diff_ratio(a: PdfRect, b: PdfRect) -> float:
    return abs(a.height - b.height) / max(a.height, b.height) if max(a.height, b.height) > 0 else 1.0


def _horiz_overlap(a: PdfRect, b: PdfRect) -> float:
    ax1, ax2 = a.x, a.x + a.width
    bx1, bx2 = b.x, b.x + b.width
    inter = max(0.0, min(ax2, bx2) - max(ax1, bx1))
    min_w = min(a.width, b.width)
    return inter / min_w if min_w > 0 else 0.0


def _is_geometrically_similar(a: PdfFieldCandidate, b: PdfFieldCandidate, cfg: DetectorConfig) -> bool:
    if a.pageIndex != b.pageIndex:
        return False
    # Semantic check first
    if not _is_compatible(a.candidateType, b.candidateType):
        return False

    iou = _rect_iou(a.rect, b.rect)
    if iou >= cfg.fusion_iou_threshold:
        return True

    # Center distance + size similarity + horizontal overlap
    dist = _center_distance(a.rect, b.rect)
    if dist > cfg.fusion_center_distance_pt:
        return False

    wdiff = _width_diff_ratio(a.rect, b.rect)
    if wdiff > cfg.fusion_width_diff_ratio:
        return False

    hdiff = _height_diff_ratio(a.rect, b.rect)
    if hdiff > cfg.fusion_height_diff_ratio:
        return False

    horiz = _horiz_overlap(a.rect, b.rect)
    if horiz < cfg.fusion_horizontal_overlap_ratio:
        return False

    # All geometric checks passed
    return True


def _is_valid(candidate: PdfFieldCandidate) -> bool:
    if candidate.pageIndex < 0:
        return False
    if not (0.0 <= candidate.confidence <= 1.0):
        return False
    r = candidate.rect
    if not all(math.isfinite(v) for v in (r.x, r.y, r.width, r.height)):
        return False
    if r.width <= 0 or r.height <= 0:
        return False
    if not candidate.sources:
        return False
    return True


def _clamp_rect(rect: PdfRect, page_width: float, page_height: float) -> PdfRect | None:
    # Clamp to page bounds, keep width/height >0
    x = max(0.0, min(rect.x, page_width - rect.width))
    y = max(0.0, min(rect.y, page_height - rect.height))
    # If rect is larger than page, shrink
    w = min(rect.width, page_width)
    h = min(rect.height, page_height)
    # After clamping, ensure still >0
    if w <= 0 or h <= 0:
        return None
    # Re-clamp position if size shrank
    x = max(0.0, min(x, page_width - w))
    y = max(0.0, min(y, page_height - h))
    return PdfRect(x=round(x, 2), y=round(y, 2), width=round(w, 2), height=round(h, 2))


def _fuse_cluster(cluster: list[PdfFieldCandidate], cfg: DetectorConfig, page_dimensions: dict[int, tuple[float, float]] | None = None) -> PdfFieldCandidate | None:
    if not cluster:
        return None
    # Deterministic: sort by page, x, y for rect averaging
    cluster_sorted = sorted(cluster, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))
    # Filter invalid
    valid = [c for c in cluster_sorted if _is_valid(c)]
    if not valid:
        return None

    # Page index is same for all (geometric similarity ensures)
    page_idx = valid[0].pageIndex

    # Rect: average of all rects (deterministic)
    avg_x = sum(c.rect.x for c in valid) / len(valid)
    avg_y = sum(c.rect.y for c in valid) / len(valid)
    avg_w = sum(c.rect.width for c in valid) / len(valid)
    avg_h = sum(c.rect.height for c in valid) / len(valid)

    # Clamp if page dimensions known
    if page_dimensions and page_idx in page_dimensions:
        pw, ph = page_dimensions[page_idx]
        clamped = _clamp_rect(PdfRect(x=avg_x, y=avg_y, width=avg_w, height=avg_h), pw, ph)
        if clamped is None:
            return None
        avg_x, avg_y, avg_w, avg_h = clamped.x, clamped.y, clamped.width, clamped.height
        # Validate after clamping
        if avg_w <= 0 or avg_h <= 0:
            return None
    else:
        # Round without clamp
        avg_x, avg_y, avg_w, avg_h = round(avg_x, 2), round(avg_y, 2), round(avg_w, 2), round(avg_h, 2)

    # Candidate type: most frequent, tie-break by first
    from collections import Counter

    types = [c.candidateType for c in valid]
    most_common_type = Counter(types).most_common(1)[0][0]

    # Sources: sorted unique
    all_sources: set[str] = set()
    source_confidences: dict[str, float] = {}
    for c in valid:
        for s in c.sources:
            all_sources.add(s)
            # Keep max confidence per source
            prev = source_confidences.get(s, 0.0)
            source_confidences[s] = max(prev, float(c.confidence))
    sources_sorted = sorted(all_sources)

    # Confidence: max of all, per spec (not sum, not 1-Π)
    fused_conf = max(float(c.confidence) for c in valid)
    fused_conf = max(0.0, min(1.0, fused_conf))

    # Provenance: merge metadata, add fusionReason
    # Keep original metadata under source keys, add fusion info
    merged_metadata: dict[str, Any] = {}
    # Determine fusion reason for diagnostics
    # Check which geometric condition triggered for first pair
    fusion_reason = "GEOMETRIC_OVERLAP"
    if len(valid) > 1:
        # If IoU was high for any pair, reason is IoU, else center distance
        any_iou = any(_rect_iou(valid[0].rect, c.rect) >= cfg.fusion_iou_threshold for c in valid[1:])
        if any_iou:
            fusion_reason = "IOU"
        else:
            fusion_reason = "CENTER_DISTANCE_AND_OVERLAP"
    else:
        fusion_reason = "SINGLE_SOURCE"

    # Merge metadata: keep list of original metadatas
    merged_metadata["fusionReason"] = fusion_reason
    merged_metadata["sourceConfidences"] = source_confidences
    merged_metadata["clusterSize"] = len(valid)
    # Store original rects for debug
    merged_metadata["originalRects"] = [
        {"pageIndex": c.pageIndex, "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height}, "sources": c.sources, "confidence": c.confidence}
        for c in valid
    ]
    # Merge other metadata (shallow)
    for c in valid:
        for k, v in c.metadata.items():
            if k not in merged_metadata:
                merged_metadata[k] = v

    try:
        rect = PdfRect(x=avg_x, y=avg_y, width=avg_w, height=avg_h)
    except Exception:
        return None

    return PdfFieldCandidate(
        pageIndex=page_idx,
        rect=rect,
        candidateType=most_common_type,
        sources=sources_sorted,
        confidence=fused_conf,
        metadata=merged_metadata,
    )


def fuse_candidates(
    candidates: list[PdfFieldCandidate],
    cfg: DetectorConfig | None = None,
    page_dimensions: dict[int, tuple[float, float]] | None = None,
) -> list[PdfFieldCandidate]:
    """Fuse geometrically similar candidates.

    Args:
        candidates: List of PdfFieldCandidate from all detectors (unsorted).
        cfg: Config with fusion thresholds. Uses defaults if None.
        page_dimensions: Optional map pageIndex -> (width, height) for clamping.

    Returns:
        List of fused, deduplicated, validated candidates. Deterministic,
        idempotent (fuse(fuse(cands)) == fuse(cands)).
    """
    if cfg is None:
        cfg = DetectorConfig()

    # Filter invalid upfront
    valid_input = [c for c in candidates if _is_valid(c)]
    if not valid_input:
        return []

    # Deterministic sort
    sorted_cands = sorted(valid_input, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y, c.rect.width, c.rect.height, tuple(sorted(c.sources))))

    clusters: list[list[PdfFieldCandidate]] = []

    for cand in sorted_cands:
        placed = False
        for cluster in clusters:
            # Check compatibility with any member of cluster (single-link)
            for member in cluster:
                if _is_geometrically_similar(cand, member, cfg):
                    cluster.append(cand)
                    placed = True
                    break
            if placed:
                break
        if not placed:
            clusters.append([cand])

    # Fuse each cluster
    fused: list[PdfFieldCandidate] = []
    for cluster in clusters:
        fc = _fuse_cluster(cluster, cfg, page_dimensions)
        if fc is not None and _is_valid(fc):
            fused.append(fc)

    # E4: never keep a new informal heuristic duplicate on top of an existing
    # line/underline/checkbox candidate. Existing detector semantics win.
    if any(c.candidateType in _E4_HEURISTIC_TYPES for c in fused):
        base = [c for c in fused if c.candidateType not in _E4_HEURISTIC_TYPES]
        e4 = [c for c in fused if c.candidateType in _E4_HEURISTIC_TYPES]
        kept_e4: list[PdfFieldCandidate] = []
        for cand in e4:
            duplicate = any(
                other.pageIndex == cand.pageIndex
                and _overlap_min_ratio(cand.rect, other.rect) >= 0.5
                for other in base
            )
            if not duplicate:
                kept_e4.append(cand)
        fused = base + kept_e4

    # Deterministic output sort
    fused_sorted = sorted(fused, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))

    # Idempotence: if input is already fused (sources contain multiple), fusing again should give same.
    # Our clustering is deterministic, so second run will produce same clusters.
    return fused_sorted
