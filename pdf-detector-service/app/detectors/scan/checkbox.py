"""Scan-aware raster checkbox guards — glyph-cavity false-positive rejection.

Background
----------
The shared grayscale checkbox raster path
(``CheckboxDetector._raster_page_candidates``) already carries a small-box
glyph gate (<10pt requires hollow-quad signature), but on CLAHE-enhanced
scan renders closed cavities inside letters (e.g. the inner hole of ``o``
in "traveling to") can still survive as ``type="CHECKBOX"`` micro-boxes.
This module adds hard scan-layer guards applied AFTER the shared raster
path, before scan CHECKBOX fields are emitted:

1. hard minimum size in source-image pixels (glyph cavities / speckles);
2. tight square aspect-ratio window;
3. text-intersection guard against the page TextLayer words (OCR or
   native) — a candidate whose centre (or a significant part) lies inside
   a word bbox is a letter cavity, never an interactive checkbox.

Pure geometry + TextLayer bboxes only: no new OCR engine, no threshold
tuning per document, no module-level mutable state.
"""
from __future__ import annotations

from typing import Any

from app.detectors.base import PdfFieldCandidate

# Real checkboxes on scans cannot be microscopic. Absolute hard floor:
# any CHECKBOX/square candidate narrower or shorter than 10px in the
# source render is a glyph cavity or speckle — never emitted.
MIN_CHECKBOX_WIDTH_PX = 10.0
MIN_CHECKBOX_HEIGHT_PX = 10.0

# Scan-layer geometry must be close to square. Tighter than the shared
# path (0.70-1.30) — glyph fragments that survive CLAHE are often
# slightly off-square.
SCAN_CHECKBOX_MIN_ASPECT_RATIO = 0.75
SCAN_CHECKBOX_MAX_ASPECT_RATIO = 1.25

# Fraction of the candidate area covered by a single word bbox that counts
# as "significant part inside text" even when the centre falls just outside
# (padded OCR bboxes, tight word edges).
SCAN_CHECKBOX_MAX_TEXT_COVERAGE = 0.30


def _rect_center(rect: Any) -> tuple[float, float]:
    return float(rect.x + rect.width / 2.0), float(rect.y + rect.height / 2.0)


def _point_in_rect(px: float, py: float, rx: float, ry: float, rw: float, rh: float) -> bool:
    return (rx <= px <= rx + rw) and (ry <= py <= ry + rh)


def _intersection_area(
    ax: float, ay: float, aw: float, ah: float,
    bx: float, by: float, bw: float, bh: float,
) -> float:
    ix0 = max(ax, bx)
    iy0 = max(ay, by)
    ix1 = min(ax + aw, bx + bw)
    iy1 = min(ay + ah, by + bh)
    return max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)


def is_text_intersected(candidate: PdfFieldCandidate, words: list[Any]) -> bool:
    """True when the candidate touches text — unconditionally rejected.

    Rejects when the candidate centre falls inside any word bbox OR when
    the candidate rect intersects a word bbox by any positive area
    (inside or crossing a TextLayer/OCR word). Letter cavities (o/u/a)
    always intersect their own word; real checkboxes stand free of text.
    All rects are canonical PDF points (bottom-left origin).
    """
    try:
        r = candidate.rect
        if r.width <= 0 or r.height <= 0:
            return False
        cx, cy = _rect_center(r)
        for w in words:
            try:
                wb = w.bbox
            except Exception:
                continue
            try:
                wx, wy, ww, wh = float(wb.x), float(wb.y), float(wb.width), float(wb.height)
            except Exception:
                continue
            if ww <= 0 or wh <= 0:
                continue
            if _point_in_rect(cx, cy, wx, wy, ww, wh):
                return True
            try:
                inter = _intersection_area(
                    float(r.x), float(r.y), float(r.width), float(r.height),
                    wx, wy, ww, wh,
                )
            except Exception:
                continue
            if inter > 0.0:
                return True
        return False
    except Exception:
        return False


def filter_scan_checkbox_candidates(
    candidates: list[PdfFieldCandidate],
    words: list[Any] | None,
    scale: float,
) -> tuple[list[PdfFieldCandidate], dict[str, int]]:
    """Apply scan-layer hard guards to raster checkbox candidates.

    Args:
        candidates: Raw ``_raster_page_candidates`` output (pt rects).
        words: TextLayer words for the same page (OCR and/or native).
            ``None``/empty disables only the text guard — size/aspect
            guards always apply.
        scale: px-per-pt render scale (``cfg.scale`` = dpi/72).

    Returns:
        (kept, stats) where stats counts rejections per reason:
        ``scan_cb_rejected_tiny`` / ``scan_cb_rejected_aspect`` /
        ``scan_cb_rejected_text``.
    """
    stats: dict[str, int] = {
        "scan_cb_rejected_tiny": 0,
        "scan_cb_rejected_aspect": 0,
        "scan_cb_rejected_text": 0,
    }
    kept: list[PdfFieldCandidate] = []
    try:
        px_per_pt = float(scale)
    except Exception:
        px_per_pt = 0.0
    if not (px_per_pt > 0):
        # Without a valid scale, size-in-px cannot be evaluated — keep the
        # aspect/text guards only (never silently drop everything).
        px_per_pt = 0.0

    words_list = list(words) if words else []

    for cand in candidates:
        try:
            r = cand.rect
            w_pt = float(r.width)
            h_pt = float(r.height)
        except Exception:
            stats["scan_cb_rejected_tiny"] += 1
            continue
        if not (w_pt > 0 and h_pt > 0):
            stats["scan_cb_rejected_tiny"] += 1
            continue

        # 1. Hard minimum size in source-image pixels.
        if px_per_pt > 0:
            w_px = w_pt * px_per_pt
            h_px = h_pt * px_per_pt
            if w_px < MIN_CHECKBOX_WIDTH_PX or h_px < MIN_CHECKBOX_HEIGHT_PX:
                stats["scan_cb_rejected_tiny"] += 1
                continue

        # 2. Tight square aspect window.
        try:
            aspect = w_pt / h_pt if h_pt > 0 else 0.0
        except Exception:
            stats["scan_cb_rejected_aspect"] += 1
            continue
        if not (
            SCAN_CHECKBOX_MIN_ASPECT_RATIO
            <= aspect
            <= SCAN_CHECKBOX_MAX_ASPECT_RATIO
        ):
            stats["scan_cb_rejected_aspect"] += 1
            continue

        # 3. Text-intersection guard (letter cavities).
        if words_list and is_text_intersected(cand, words_list):
            stats["scan_cb_rejected_text"] += 1
            continue

        kept.append(cand)
    return kept, stats


def text_words_for_page(text_layer: Any | None, page_index: int) -> list[Any]:
    """All TextLayer words (native + OCR) for one page.

    Unlike ``ocr_words_for_page`` (OCR-only, used for LINEBLANK confidence
    enrichment), the checkbox text guard must also fire on MIXED pages
    where the words are native. Missing/empty layers yield [] (guard off).
    """
    if text_layer is None:
        return []
    try:
        pages = getattr(text_layer, "pages", None) or []
        for page in pages:
            try:
                if int(getattr(page, "page_index", -1)) != int(page_index):
                    continue
            except Exception:
                continue
            try:
                return list(getattr(page, "words", None) or [])
            except Exception:
                return []
    except Exception:
        return []
    return []
