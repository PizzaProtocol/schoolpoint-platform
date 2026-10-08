"""Experimental OpenCV+ML candidate fusion (Stage 1: benchmark/shadow ONLY).

Not wired into the production path. Used by the benchmark runner and shadow
diagnostics to compare:

    OpenCV candidates + ML candidates
      -> IoU matching
      -> matched | ml-only | opencv-only
      -> combined (ONE physical object -> ONE candidate)

Matched pairs merge provenance (sources union, e.g. ["CHECKBOX","ML"]) and
keep the higher-confidence geometry. ML confidence is NOT mathematically
mixed with OpenCV geometric scores — no 1-prod(1-c) blending; the winner's
confidence stands, provenance records the agreement.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from app.detectors.image.base import ImageFieldCandidate


def rect_iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    ix0, iy0 = max(ax, bx), max(ay, by)
    ix1, iy1 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
    if inter <= 0:
        return 0.0
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


def _key(c: ImageFieldCandidate) -> tuple[float, float, float, float]:
    return (c.rect.x, c.rect.y, c.rect.width, c.rect.height)


@dataclass
class FusionResult:
    """Outcome of experimental fusion on one page."""

    matched: list[tuple[ImageFieldCandidate, ImageFieldCandidate]] = field(default_factory=list)
    ml_only: list[ImageFieldCandidate] = field(default_factory=list)
    opencv_only: list[ImageFieldCandidate] = field(default_factory=list)
    combined: list[ImageFieldCandidate] = field(default_factory=list)
    class_disagreements: int = 0


def fuse_image_candidates(
    opencv: list[ImageFieldCandidate],
    ml: list[ImageFieldCandidate],
    iou_threshold: float = 0.5,
) -> FusionResult:
    """Greedy IoU matching (highest ML confidence first), same page only."""
    result = FusionResult()
    ml_sorted = sorted(ml, key=lambda c: (-c.confidence, c.rect.x, c.rect.y))
    used_opencv: set[int] = set()

    for m in ml_sorted:
        best_i = -1
        best_iou = 0.0
        for i, o in enumerate(opencv):
            if i in used_opencv or o.pageIndex != m.pageIndex:
                continue
            iou = rect_iou(_key(m), _key(o))
            if iou >= iou_threshold and iou > best_iou:
                best_iou = iou
                best_i = i
        if best_i >= 0:
            o = opencv[best_i]
            used_opencv.add(best_i)
            result.matched.append((o, m))
            if o.candidateType != m.candidateType:
                result.class_disagreements += 1
            # Winner keeps geometry+confidence; provenance merges.
            winner = m if m.confidence >= o.confidence else o
            merged_sources = sorted(set(o.sources) | set(m.sources))
            result.combined.append(
                ImageFieldCandidate(
                    pageIndex=winner.pageIndex,
                    rect=winner.rect,
                    candidateType=winner.candidateType,
                    sources=merged_sources,
                    confidence=winner.confidence,
                    metadata={
                        **(winner.metadata or {}),
                        "fusion": "matched",
                        "fusion_iou": round(best_iou, 3),
                        "fusion_opencv_type": o.candidateType,
                        "fusion_ml_type": m.candidateType,
                    },
                )
            )
        else:
            result.ml_only.append(m)
            result.combined.append(m)

    for i, o in enumerate(opencv):
        if i not in used_opencv:
            result.opencv_only.append(o)
            result.combined.append(o)

    result.combined.sort(key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))
    return result


# ----------------------------------------------------------------------
# Dict-level helpers (API DTO shape used by detect.py / benchmark runner).
# A field dict carries: page, rect{x,y,w,h}, confidence, source, type,
# candidateType — in ONE consistent space (pt bottom-left pre-mapping,
# or original pixels post-mapping; callers must not mix spaces).
# ----------------------------------------------------------------------

def _dict_key(d: dict) -> tuple[float, float, float, float]:
    r = d.get("rect", {}) if isinstance(d, dict) else {}
    return (
        float(r.get("x", 0.0)),
        float(r.get("y", 0.0)),
        float(r.get("width", 0.0)),
        float(r.get("height", 0.0)),
    )


def _is_checkbox_dict(d: dict) -> bool:
    return d.get("type") == "CHECKBOX" or d.get("candidateType") == "CHECKBOX"


def ml_candidate_to_dict(c: ImageFieldCandidate) -> dict:
    """ML provider candidate -> API DTO dict (source stays "ML")."""
    is_cb = c.candidateType == "CHECKBOX"
    return {
        "page": c.pageIndex,
        "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height},
        "confidence": c.confidence,
        "source": "ML",
        "type": "CHECKBOX" if is_cb else "TEXT",
        "candidateType": c.candidateType,
    }


def merge_ml_dicts_into_pool(
    pool: list[dict],
    ml_dicts: list[dict],
    iou_threshold: float = 0.5,
    stats: dict | None = None,
) -> list[dict]:
    """Experimental production-inclusion merge (IMAGE branch only).

    Same-class (checkbox vs text-line) IoU>=threshold pairs describe one
    physical object: the higher confidence wins (ties keep the pool/OpenCV
    entry for production stability). ML-only entries are appended.
    One physical object -> one candidate; never double-counts.
    """
    merged = list(pool)
    n_merged = 0
    for m in ml_dicts:
        if m.get("page") is None or not isinstance(m.get("rect"), dict):
            continue
        m_cb = _is_checkbox_dict(m)
        best_i = -1
        best_iou = 0.0
        for i, o in enumerate(merged):
            if o.get("page") != m.get("page"):
                continue
            if _is_checkbox_dict(o) != m_cb:
                continue
            iou = rect_iou(_dict_key(m), _dict_key(o))
            if iou >= iou_threshold and iou > best_iou:
                best_iou = iou
                best_i = i
        if best_i >= 0:
            n_merged += 1
            try:
                if float(m.get("confidence", 0.0)) > float(merged[best_i].get("confidence", 0.0)):
                    merged[best_i] = m
            except Exception:
                pass
        else:
            merged.append(m)
    if stats is not None:
        stats["ml_merged_duplicates"] = n_merged
        stats["ml_added"] = len(ml_dicts) - n_merged
    return merged


def shadow_compare_dicts(
    opencv_final: list[dict],
    ml_mapped: list[dict],
    iou_threshold: float = 0.5,
) -> dict:
    """Shadow comparison in ONE space (both args must share coordinates).

    Returns {overlap, ml_only, opencv_only} counts (same-class matching).
    Never mutates inputs, never affects final fields.
    """
    used_ml: set[int] = set()
    overlap = 0
    for o in opencv_final:
        o_cb = _is_checkbox_dict(o)
        best_j = -1
        best_iou = 0.0
        for j, m in enumerate(ml_mapped):
            if j in used_ml or m.get("page") != o.get("page"):
                continue
            if _is_checkbox_dict(m) != o_cb:
                continue
            iou = rect_iou(_dict_key(o), _dict_key(m))
            if iou >= iou_threshold and iou > best_iou:
                best_iou = iou
                best_j = j
        if best_j >= 0:
            used_ml.add(best_j)
            overlap += 1
    ml_only = len(ml_mapped) - len(used_ml)
    opencv_only = len(opencv_final) - overlap
    return {"overlap": overlap, "ml_only": ml_only, "opencv_only": opencv_only}
