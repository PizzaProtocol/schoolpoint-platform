from __future__ import annotations

from typing import Any

import fitz

from app.adapters.blank_adapter import BlankFieldAdapter
from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.text.underscore_detector import UnderscoreBlankDetector
from app.detectors.visual.dotted_detector import DottedBlankDetector
from app.detectors.ocr.ocr_detector import OcrFieldDetector
from app.detectors.text.text_context_detector import TextContextDetector
from app.detectors.visual.opencv_adapter import OpenCvFieldDetector
from app.detectors.visual.pdf_vector_detector import PdfVectorFieldDetector
from app.detectors.checkbox_detector import CheckboxDetector
from app.detectors.bracket_blank_detector import BracketBlankDetector
from app.detectors.insertion_point_detector import InsertionPointDetector
from app.detectors.long_line_filter import filter_decorative_long_lines
from app.detectors.raster_guard import (
    build_page_rasters,
    filter_graphic_fields,
    filter_raw_lines,
)
from app.detectors.table_cell_detector import TableCellDetector
from app.detectors.scan import ScanAwarePdfDetector
from app.exceptions import InvalidPdfError
from app.schemas.detection import DetectionDiagnostics, DetectedField
from app.services.pdf_renderer import render_pdf_pages_to_grayscale
from app.text.document_text_service import DocumentTextService


def _rect_iou(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
) -> float:
    """Compute Intersection-over-Union for two (x, y, w, h) rects.

    Both rects must be in the same coordinate system.
    """
    ax, ay, aw, ah = a
    bx, by, bw, bh = b

    inter_x1 = max(ax, bx)
    inter_y1 = max(ay, by)
    inter_x2 = min(ax + aw, bx + bw)
    inter_y2 = min(ay + ah, by + bh)

    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter_area = inter_w * inter_h

    if inter_area <= 0.0:
        return 0.0

    union_area = aw * ah + bw * bh - inter_area
    if union_area <= 0.0:
        return 0.0

    return inter_area / union_area


def _rect_horiz_overlap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
) -> float:
    """Fraction of the shorter x-range covered by both rects."""
    ax, _, aw, _ = a
    bx, _, bw, _ = b
    ix0 = max(ax, bx)
    ix1 = min(ax + aw, bx + bw)
    inter_w = max(0.0, ix1 - ix0)
    min_w = min(aw, bw)
    return inter_w / min_w if min_w > 0 else 0.0


def _rect_vert_gap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
) -> float:
    """Vertical gap between two rects (0 if overlapping, positive if apart)."""
    ay, ah = a[1], a[3]
    by, bh = b[1], b[3]
    a_top = ay + ah
    b_top = by + bh
    if a_top < by:
        return by - a_top
    if b_top < ay:
        return ay - b_top
    return 0.0


# Raster checkbox gating (DIGITAL architectural ban): raster OpenCV checkbox
# detection may run ONLY on RASTER/MIXED pages. On DIGITAL pages text is
# vector fonts and glyph cavities (o/u/a) become micro-CHECKBOX FPs, so the
# raster path is skipped there — vector drawings stay allowed (sanctioned
# DIGITAL source alongside AcroForm and explicit underscore blanks).
# The scan-aware pipeline (LINEBLANK/CHECKBOX) already gates itself to
# RASTER/MIXED in ScanAwarePdfDetector.detect; this helper gates the
# standalone CheckboxDetector raster path used below.
_RASTER_ALLOWED_KINDS = frozenset({"RASTER", "MIXED"})


def _raster_allowed_pages(
    pdf_bytes: bytes,
    scan_classification: dict[str, Any] | dict[int, str] | None,
) -> tuple[set[int], list[int]]:
    """Pages where raster checkbox detection may run (RASTER/MIXED only).

    Hard rule (Digital Page Override): if a page carries any native text
    (PDF text layer), it is treated as DIGITAL and the raster checkbox path
    is strictly forbidden there — even when the page also holds background
    or decorative images. This excludes glyph-cavity FPs inside letters
    (o/u/a/O/S) on exercise pages with substrate artwork.

    Pages without native text defer to the scan classification when
    available (scan toggle on); otherwise a pure image probe applies
    (scan toggle off, no extra render). Returns (allowed, digital_skipped).
    Never raises.
    """
    # Normalized scan classification (int page -> kind string), if provided.
    norm_classification: dict[int, str] = {}
    if scan_classification:
        try:
            for raw_idx, kind in dict(scan_classification).items():
                try:
                    norm_classification[int(raw_idx)] = str(kind)
                except Exception:
                    continue
        except Exception:
            norm_classification = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception:
        return set(), []
    try:
        allowed: set[int] = set()
        skipped: list[int] = []
        for i in range(len(doc)):
            page = doc[i]
            # 1. Native text present -> forcibly DIGITAL (raster banned),
            # regardless of background/decorative images on the page.
            try:
                _probe_text: Any = page.get_text("text")
                has_native_text = isinstance(_probe_text, str) and len(_probe_text.strip()) > 0
            except Exception:
                has_native_text = False
            if has_native_text:
                skipped.append(i)
                continue
            # 2. No native text at all (pure scan/image): defer to the scan
            # classification when the scan toggle produced one.
            if i in norm_classification:
                if norm_classification[i] in _RASTER_ALLOWED_KINDS:
                    allowed.add(i)
                else:
                    skipped.append(i)
                continue
            # 3. No classification (scan toggle off): pure image probe.
            # Pages without any embedded image can never be a scan.
            try:
                has_images = len(page.get_images(full=True)) > 0
            except Exception:
                has_images = True  # uninspectable -> keep legacy behavior
            if has_images:
                allowed.add(i)
            else:
                skipped.append(i)
        return allowed, sorted(skipped)
    finally:
        try:
            doc.close()
        except Exception:
            pass


# Final hard kill-switch (browser DoD): on pages carrying native text, no
# CHECKBOX field may survive when it is micro-sized (<12pt on any axis) or
# intersects a native word bbox. Unlike the anti-glyph barrier above (which
# needs the shared TextLayer and therefore only guards when the scan toggle
# is on), this switch probes native words directly via fitz, so it holds
# regardless of toggle state or which detector path produced the candidate.
# Micro-CHECKBOX frames inside letters (5-8pt) on live-text pages are
# dropped unconditionally; free-standing real-size boxes are untouched.
KILL_SWITCH_MICRO_PT = 12.0


def _kill_switch_native_words(
    pdf_bytes: bytes,
) -> tuple[set[int], dict[int, list[tuple[float, float, float, float]]]]:
    """Native-text pages + their word bboxes in canonical PDF points.

    Returns (digital_pages_with_text, words_by_page). Never raises; on any
    failure returns (empty set, {}) which disables the switch (fail-open,
    same as before the switch existed).
    """
    pages_with_text: set[int] = set()
    words_by_page: dict[int, list[tuple[float, float, float, float]]] = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception:
        return pages_with_text, words_by_page
    try:
        for idx in range(len(doc)):
            try:
                page = doc[idx]
                page_h = float(page.rect.height)
            except Exception:
                continue
            try:
                _probe_text: Any = page.get_text("text")
                has_text = isinstance(_probe_text, str) and len(_probe_text.strip()) > 0
            except Exception:
                has_text = False
            if not has_text:
                continue
            pages_with_text.add(idx)
            rects: list[tuple[float, float, float, float]] = []
            try:
                for w in page.get_text("words") or []:
                    try:
                        x0, y0, x1, y1 = (float(w[0]), float(w[1]), float(w[2]), float(w[3]))
                    except Exception:
                        continue
                    if x1 <= x0 or y1 <= y0:
                        continue
                    # fitz words are top-left origin -> canonical bottom-left.
                    rects.append((x0, page_h - y1, x1 - x0, y1 - y0))
            except Exception:
                rects = []
            words_by_page[idx] = rects
    finally:
        try:
            doc.close()
        except Exception:
            pass
    return pages_with_text, words_by_page


def _is_kill_switch_rejected(
    field: dict[str, Any], words: list[tuple[float, float, float, float]]
) -> str | None:
    """Kill-switch verdict for one CHECKBOX field dict on a text page.

    Returns "micro" / "text" when the field must be dropped, None to keep.
    Unparseable rects are kept (never drop on uncertain evidence).
    """
    try:
        r = field.get("rect") or {}
        w_pt = float(r.get("width", 0.0))
        h_pt = float(r.get("height", 0.0))
        fx = float(r.get("x", 0.0))
        fy = float(r.get("y", 0.0))
    except Exception:
        return None
    if not (w_pt > 0 and h_pt > 0):
        return None
    if w_pt < KILL_SWITCH_MICRO_PT or h_pt < KILL_SWITCH_MICRO_PT:
        return "micro"
    if not words:
        return None
    cx = fx + w_pt / 2.0
    cy = fy + h_pt / 2.0
    for wx, wy, ww, wh in words:
        if ww <= 0 or wh <= 0:
            continue
        if wx <= cx <= wx + ww and wy <= cy <= wy + wh:
            return "text"
        ix0 = max(fx, wx)
        iy0 = max(fy, wy)
        ix1 = min(fx + w_pt, wx + ww)
        iy1 = min(fy + h_pt, wy + wh)
        if ix1 > ix0 and iy1 > iy0:
            return "text"
    return None


# Anti-glyph hard barrier (visual/browser DoD): no CHECKBOX/square field
# may be smaller than 10px on any axis in the source render, and any
# candidate inside or crossing a TextLayer word bbox is unconditionally
# dropped (letter cavities o/u/a, never interactive fields). Local helper
# (no new cross-layer dependency) applied to every CHECKBOX dict before
# dedup/grouping, on DIGITAL/MIXED/RASTER pages alike.
ANTI_GLYPH_MIN_PX = 10.0


def _words_for_page(text_layer: Any | None, page: int) -> list[Any]:
    if text_layer is None:
        return []
    try:
        for p in getattr(text_layer, "pages", None) or []:
            try:
                if int(getattr(p, "page_index", -1)) != int(page):
                    continue
            except Exception:
                continue
            try:
                return list(getattr(p, "words", None) or [])
            except Exception:
                return []
    except Exception:
        return []
    return []


def _is_anti_glyph_rejected(
    field: dict[str, Any], words: list[Any], scale: float
) -> bool:
    """True when a CHECKBOX field dict must be dropped as glyph noise."""
    try:
        r = field.get("rect") or {}
        w_pt = float(r.get("width", 0.0))
        h_pt = float(r.get("height", 0.0))
        if not (w_pt > 0 and h_pt > 0):
            return True
        try:
            px = float(scale)
        except Exception:
            px = 0.0
        if px > 0 and (w_pt * px < ANTI_GLYPH_MIN_PX or h_pt * px < ANTI_GLYPH_MIN_PX):
            return True
        if not words:
            return False
        fx = float(r.get("x", 0.0))
        fy = float(r.get("y", 0.0))
        cx = fx + w_pt / 2.0
        cy = fy + h_pt / 2.0
        for w in words:
            try:
                wb = w.bbox
                wx, wy, ww, wh = float(wb.x), float(wb.y), float(wb.width), float(wb.height)
            except Exception:
                continue
            if ww <= 0 or wh <= 0:
                continue
            if wx <= cx <= wx + ww and wy <= cy <= wy + wh:
                return True
            ix0 = max(fx, wx)
            iy0 = max(fy, wy)
            ix1 = min(fx + w_pt, wx + ww)
            iy1 = min(fy + h_pt, wy + wh)
            if ix1 > ix0 and iy1 > iy0:
                return True
        return False
    except Exception:
        return False


_SOURCE_PRIORITY: dict[str, int] = {
    "ACROFORM": 0,
    "UNDERSCORE": 1,
    "OPENCV": 2,
    "DOTTED": 3,
    "VECTOR": 4,
    "TEXT_CONTEXT": 5,
    "OCR": 6,
    "CHECKBOX": 7,
    # E4 informal-field heuristics: below existing detector provenance so
    # any overlap keeps the established line/underline/checkbox candidate.
    "TABLE_CELL": 20,
    "BRACKET_BLANK": 21,
    "INSERTION_POINT": 22,
    # Scan-aware raster TEXT blanks (Phase 10): lowest priority so they
    # add recall where existing detectors miss on scanned pages but never
    # displace an existing candidate from a digital/vector pipeline.
    "LINEBLANK": 99,
}

_E4_HEURISTIC_SOURCES = frozenset({"TABLE_CELL", "BRACKET_BLANK", "INSERTION_POINT"})
_E4_HEURISTIC_TYPES = frozenset({"TABLE_CELL", "BRACKET_BLANK", "INSERTION_POINT"})


def _is_e4_heuristic(field: dict[str, Any]) -> bool:
    return (
        str(field.get("source") or "").upper() in _E4_HEURISTIC_SOURCES
        or str(field.get("candidateType") or "").upper() in _E4_HEURISTIC_TYPES
    )


def _candidates_to_field_dicts(candidates: list[PdfFieldCandidate]) -> list[dict[str, Any]]:
    """Convert E4 PdfFieldCandidate objects to API field dicts."""
    out: list[dict[str, Any]] = []
    for c in candidates:
        try:
            source = c.sources[0] if len(c.sources) == 1 else "+".join(sorted(c.sources))
            d: dict[str, Any] = {
                "page": c.pageIndex,
                "rect": {
                    "x": c.rect.x,
                    "y": c.rect.y,
                    "width": c.rect.width,
                    "height": c.rect.height,
                },
                "confidence": c.confidence,
                "source": source or "UNKNOWN",
                "type": "TEXT",
                "candidateType": c.candidateType,
            }
            if c.baseline is not None:
                d["baseline"] = c.baseline
            out.append(d)
        except Exception:
            continue
    return out


def _rect_min_overlap_ratio(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
) -> float:
    """Intersection area divided by the smaller rectangle area."""
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    ix0 = max(ax, bx)
    iy0 = max(ay, by)
    ix1 = min(ax + aw, bx + bw)
    iy1 = min(ay + ah, by + bh)
    inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
    if inter <= 0.0:
        return 0.0
    min_area = min(aw * ah, bw * bh)
    return inter / min_area if min_area > 0 else 0.0


def _is_same_logical_field(
    a_rect: tuple[float, float, float, float],
    b_rect: tuple[float, float, float, float],
    a_source: str,
    b_source: str,
) -> bool:
    """Determine whether two fields from different detectors represent the
    same logical blank, even when IoU is low.

    This handles the common case where a DOTTED detector finds a thin
    underline (h ≈ 1–2 pt) and an OPENCV detector finds the surrounding
    fill-in box (h ≈ 14 pt).  IoU is very low because the heights differ
    by 10×, but the fields clearly represent the same blank.

    Returns True when both fields satisfy ALL of:
    - high horizontal overlap (≥ 70% of the shorter width)
    - similar widths (within 40% of each other)
    - the thin field's Y center is within the tall field's vertical extent
      (with a small tolerance for the underline being just above the box)
    """
    # Phase 8: CHECKBOX is semantically distinct from line blanks — never same logical field
    if a_source == "CHECKBOX" or b_source == "CHECKBOX":
        return False
    ax, ay, aw, ah = a_rect
    bx, by, bw, bh = b_rect

    # Identify which is the thin line and which is the tall box
    if ah <= bh:
        thin_x, thin_y, thin_w, thin_h = ax, ay, aw, ah
        tall_x, tall_y, tall_w, tall_h = bx, by, bw, bh
    else:
        thin_x, thin_y, thin_w, thin_h = bx, by, bw, bh
        tall_x, tall_y, tall_w, tall_h = ax, ay, aw, ah

    # Must be a thin-line vs tall-box relationship
    if thin_h > 8.0 or tall_h < 8.0:
        return False

    # Horizontal overlap: fraction of the shorter width
    ix0 = max(thin_x, tall_x)
    ix1 = min(thin_x + thin_w, tall_x + tall_w)
    inter_w = max(0.0, ix1 - ix0)
    min_w = min(thin_w, tall_w)
    if min_w <= 0:
        return False
    horiz_overlap = inter_w / min_w
    if horiz_overlap < 0.70:
        return False

    # Width similarity
    width_ratio = min(thin_w, tall_w) / max(thin_w, tall_w) if max(thin_w, tall_w) > 0 else 0
    if width_ratio < 0.60:
        return False

    # Thin line's Y center must be near the tall box's vertical extent
    thin_cy = thin_y + thin_h / 2
    tall_top = tall_y
    tall_bottom = tall_y + tall_h
    # Allow the thin line to be up to 5pt above the tall box (underline above fill area)
    tolerance = 5.0
    if thin_cy < tall_top - tolerance or thin_cy > tall_bottom + tolerance:
        return False

    return True


def _is_same_source_dotted_duplicate(
    a_rect: tuple[float, float, float, float],
    b_rect: tuple[float, float, float, float],
) -> bool:
    """Detect duplicate DOTTED contours for the same physical blank.

    Two thin-line DOTTED candidates are duplicates when they are
    clearly two contours/fragments of the same visual line:

    - both are thin (h < 6pt)
    - high horizontal overlap (≥ 70% of the shorter width)
    - similar widths (within 40%)
    - small x displacement relative to width
    - close vertical separation (within 25pt, but not identical Y)
    - similar line thickness (height ratio within 3×)
    """
    ax, ay, aw, ah = a_rect
    bx, by, bw, bh = b_rect

    # Both must be thin lines
    if ah > 6.0 or bh > 6.0:
        return False

    # Horizontal overlap
    ix0 = max(ax, bx)
    ix1 = min(ax + aw, bx + bw)
    inter_w = max(0.0, ix1 - ix0)
    min_w = min(aw, bw)
    if min_w <= 0:
        return False
    horiz_overlap = inter_w / min_w
    if horiz_overlap < 0.70:
        return False

    # Width similarity
    width_ratio = min(aw, bw) / max(aw, bw) if max(aw, bw) > 0 else 0
    if width_ratio < 0.60:
        return False

    # X displacement relative to width
    x_disp = abs(ax - bx)
    if x_disp > 0.3 * max(aw, bw):
        return False

    # Vertical separation
    cy_a = ay + ah / 2
    cy_b = by + bh / 2
    vert_sep = abs(cy_a - cy_b)
    if vert_sep > 25.0:
        return False

    # Line thickness similarity
    h_ratio = min(ah, bh) / max(ah, bh) if max(ah, bh) > 0 else 0
    if h_ratio < 0.33:
        return False

    return True


def _deduplicate_fields(
    fields: list[dict[str, Any]],
    iou_threshold: float = 0.5,
    vert_adj_threshold: float = 5.0,
    horiz_overlap_threshold: float = 0.5,
    diagnostics: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Remove duplicate fields based on spatial overlap or adjacency.

    Deduplication rules (applied in order):

    1. **IoU ≥ threshold** → duplicates regardless of source.
    2. **Cross-source same logical field** → a thin line (DOTTED) and a
       tall box (OPENCV) that clearly represent the same blank.
    3. **Cross-source adjacency** → horizontally overlapping, vertically
       adjacent fields from different sources.
    4. **Same-source DOTTED duplicate** → two thin-line contours of the
       same physical blank.

    When duplicates are found, the field with the higher semantic priority
    (lower number) is kept: ACROFORM > UNDERSCORE > OPENCV > DOTTED.

    Args:
        fields: List of field dicts, each must have ``source``, ``page``,
            and ``rect``.
        iou_threshold: IoU at or above which two fields are duplicates.
        vert_adj_threshold: Max vertical gap (pt) for adjacency-based dedup.
        horiz_overlap_threshold: Min horizontal overlap fraction for
            adjacency-based dedup.
        diagnostics: Optional mutable dict to receive removal diagnostics.

    Returns:
        Deduplicated list preserving original insertion order for kept fields.
    """
    kept: list[dict[str, Any]] = []
    removals: list[dict[str, Any]] = []

    for candidate in fields:
        c_rect_raw = candidate.get("rect")
        if not isinstance(c_rect_raw, dict):
            kept.append(candidate)
            continue

        c_rect = (
            c_rect_raw.get("x", 0),
            c_rect_raw.get("y", 0),
            c_rect_raw.get("width", 0),
            c_rect_raw.get("height", 0),
        )
        c_source = candidate.get("source", "")
        c_priority = _SOURCE_PRIORITY.get(c_source, 99)
        c_page = candidate.get("page")

        dominated = False
        for i, existing in enumerate(kept):
            if existing.get("page") != c_page:
                continue

            e_rect_raw = existing.get("rect")
            if not isinstance(e_rect_raw, dict):
                continue

            e_rect = (
                e_rect_raw.get("x", 0),
                e_rect_raw.get("y", 0),
                e_rect_raw.get("width", 0),
                e_rect_raw.get("height", 0),
            )

            e_source = existing.get("source", "")
            e_priority = _SOURCE_PRIORITY.get(e_source, 99)

            # E4: new informal heuristics must never duplicate an existing
            # line/underline/checkbox candidate (established detector wins).
            c_is_e4 = _is_e4_heuristic(candidate)
            e_is_e4 = _is_e4_heuristic(existing)
            if c_is_e4 != e_is_e4:
                overlap_ratio = _rect_min_overlap_ratio(c_rect, e_rect)
                if overlap_ratio >= 0.5:
                    if c_is_e4:
                        removals.append({
                            "source": c_source,
                            "rect": c_rect_raw,
                            "reason": "E4_OVERLAP_EXISTING",
                            "kept_source": e_source,
                        })
                        dominated = True
                        break
                    kept[i] = candidate
                    removals.append({
                        "source": e_source,
                        "rect": e_rect_raw,
                        "reason": "E4_OVERLAP_EXISTING",
                        "kept_source": c_source,
                    })
                    dominated = True
                    break
                continue

            # Phase 8: CHECKBOX is isolated — only dedup CHECKBOX↔CHECKBOX via IoU, never with line blanks
            if c_source == "CHECKBOX" or e_source == "CHECKBOX":
                iou = _rect_iou(c_rect, e_rect)
                # Use lower IoU for checkbox (vector+raster may have slight shift)
                checkbox_iou_thr = 0.30
                thr = checkbox_iou_thr if c_source == "CHECKBOX" and e_source == "CHECKBOX" else iou_threshold
                if c_source == "CHECKBOX" and e_source == "CHECKBOX" and iou >= thr:
                    reason = "IOU_CHECKBOX"
                else:
                    # CHECKBOX vs non-CHECKBOX never duplicates; CHECKBOX vs CHECKBOX with low IoU = separate fields
                    continue

            else:
                # Rule 1: IoU threshold
                iou = _rect_iou(c_rect, e_rect)
                if iou >= iou_threshold:
                    reason = "IOU"
                # Rule 2: Cross-source same logical field (thin line + tall box)
                elif c_source != e_source and _is_same_logical_field(
                    c_rect, e_rect, c_source, e_source,
                ):
                    reason = "CROSS_SOURCE_SAME_FIELD"
                # Rule 3: Cross-source adjacency
                elif c_source != e_source:
                    horiz = _rect_horiz_overlap(c_rect, e_rect)
                    vert = _rect_vert_gap(c_rect, e_rect)
                    if horiz >= horiz_overlap_threshold and vert <= vert_adj_threshold:
                        reason = "CROSS_SOURCE_ADJACENT"
                    else:
                        continue
                # Rule 4: Same-source DOTTED duplicate
                elif c_source == "DOTTED" and e_source == "DOTTED":
                    if _is_same_source_dotted_duplicate(c_rect, e_rect):
                        reason = "SAME_SOURCE_DUPLICATE"
                    else:
                        continue
                else:
                    continue

            # Keep the higher-priority field
            if c_priority < e_priority:
                kept[i] = candidate
                removals.append({
                    "source": e_source,
                    "rect": e_rect_raw,
                    "reason": reason,
                    "kept_source": c_source,
                })
            else:
                removals.append({
                    "source": c_source,
                    "rect": c_rect_raw,
                    "reason": reason,
                    "kept_source": e_source,
                })
            dominated = True
            break

        if not dominated:
            kept.append(candidate)

    if diagnostics is not None:
        diagnostics["dedup_removed"] = len(removals)
        diagnostics["dedup_removals"] = removals

    return kept


class DetectorService:
    """Orchestrates PDF blank field detection across multiple detectors.

    Phase 1 introduces the FieldDetector interface and PdfFieldCandidate
    intermediate model. Existing detectors are adapted, not rewritten.
    The external API (detect_all / detect_fields) remains unchanged for
    backward compatibility; the new candidate pipeline is exposed via
    detect_candidates for future Fusion/Dedup/Validation phases.
    """

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        # Legacy inner detector — kept unchanged for backward compat
        self._opencv_detector = PdfBlankDetector(self.cfg)
        # New adapter layer — Phase 1 (wraps existing detector, no rewrite)
        self._opencv_adapter = OpenCvFieldDetector(self.cfg)
        # Phase 2 — PDF-native vector detector (independent source)
        self._vector_detector = PdfVectorFieldDetector(self.cfg)
        # Phase 4.5/4.6 — Text extraction via DocumentTextService + TextContextDetector (TextLayer)
        self._text_context_detector = TextContextDetector(self.cfg)
        self._document_text_service = DocumentTextService()
        # Phase 5 — OCR detector (independent, raster-only pages, replaceable adapter) — kept for legacy, shares OcrEngine
        self._ocr_detector = OcrFieldDetector(self.cfg)
        self._underscore_detector = UnderscoreBlankDetector()
        self._dotted_detector = DottedBlankDetector(self.cfg)
        # Phase 8 — Checkbox detector (independent, vector + raster)
        self._checkbox_detector = CheckboxDetector(self.cfg)
        # Phase 10 — Scan-aware detection (per-page RASTER/MIXED composition)
        self._scan_detector = ScanAwarePdfDetector(self.cfg)
        # E4 — independent informal-field heuristics
        self._table_cell_detector = TableCellDetector(self.cfg)
        self._bracket_blank_detector = BracketBlankDetector(self.cfg)
        self._insertion_point_detector = InsertionPointDetector(self.cfg)

    def detect_fields(
        self, pdf_bytes: bytes,
    ) -> tuple[list[DetectedField], DetectionDiagnostics]:
        """Detect blank input fields in a PDF using the OpenCV pipeline.

        Args:
            pdf_bytes: Raw PDF file content.

        Raises:
            InvalidPdfError: If the PDF cannot be parsed or processed.

        Returns:
            (fields, diagnostics) — fields are ready for the frontend.
        """
        try:
            return self._opencv_detector.detect(pdf_bytes)
        except InvalidPdfError:
            raise
        except fitz.FileDataError as e:
            raise InvalidPdfError(f"Corrupt PDF: {e}") from e
        except fitz.EmptyFileError as e:
            raise InvalidPdfError("Empty or unreadable PDF") from e
        except TypeError as e:
            raise InvalidPdfError(f"Invalid PDF structure: {e}") from e

    def detect_candidates(
        self, pdf_bytes: bytes,
    ) -> list[PdfFieldCandidate]:
        """Phase 1 — candidate pipeline entry point.

        Wraps the existing OpenCV detector via the FieldDetector
        interface. Returns intermediate PdfFieldCandidate objects
        (not final PdfExerciseField). Future phases will aggregate
        candidates from Vector/Text/OCR detectors, then Fuse/Dedup/
        Validate to produce final fields.

        The existing detect_fields / detect_all remain unchanged for
        backward compatibility; this method is additive.
        """
        return self._opencv_adapter.detect(pdf_bytes)

    def detect_vector_candidates(
        self, pdf_bytes: bytes,
    ) -> list[PdfFieldCandidate]:
        """Phase 2 — PDF-native vector detector (independent source).

        Analyzes page.get_drawings() for vector primitives. Returns
        candidates in canonical PDF coordinates. For scanned PDFs it
        returns [] — this is normal and not an error. Fusion/Dedup
        between detectors is not performed in Phase 2; callers should
        treat OpenCV and Vector results as independent.
        """
        return self._vector_detector.detect(pdf_bytes)

    def detect_text_candidates(
        self, pdf_bytes: bytes,
    ) -> list[PdfFieldCandidate]:
        """Phase 4.6.1 — TextLayer via DocumentTextService + TextContextDetector (canonical).

        No fallback to legacy rawdict/OCR. If TextLayer extraction fails, error propagates for diagnostics.
        """
        layer = self._document_text_service.extract_pdf(pdf_bytes)
        return self._text_context_detector.enrich_layer(layer)

    def detect_ocr_candidates(
        self, pdf_bytes: bytes,
    ) -> list[PdfFieldCandidate]:
        """Legacy OCR path — compatibility only, not used in canonical production pipeline.

        After Phase 4.6.1, OCR-derived text candidates come via DocumentTextService → TextLayer → TextContextDetector.
        This method remains for tests/compatibility but is NOT part of detect_fused_candidates / detect_all.
        """
        return self._ocr_detector.detect(pdf_bytes)

    def detect_checkbox_candidates(
        self, pdf_bytes: bytes,
        raster_allowed_pages: set[int] | None = None,
    ) -> list[PdfFieldCandidate]:
        """Phase 8 — Checkbox detector (independent source).

        Detects square checkbox outlines via vector (all pages) and raster
        (only ``raster_allowed_pages`` = RASTER/MIXED pages) paths. On
        DIGITAL pages the raster OpenCV path is architecturally forbidden
        (vector-font glyph cavities); pass None for legacy all-pages
        behavior (unit tests, non-gated callers).
        Returns candidates in canonical PDF coordinates with
        candidateType="CHECKBOX" and sources=["CHECKBOX"].
        For PDFs without checkboxes returns [] (graceful).
        """
        return self._checkbox_detector.detect(
            pdf_bytes, raster_allowed_pages=raster_allowed_pages
        )

    def detect_fused_candidates(
        self, pdf_bytes: bytes,
    ) -> list[PdfFieldCandidate]:
        """Phase 4.6.1 — Candidate Fusion (canonical, single OCR path).

        Collects candidates from all detectors (OpenCV, Vector, Text via TextLayer).
        Legacy OcrFieldDetector is NOT part of fused pipeline — OCR now via TextLayer.
        """
        all_cands: list[PdfFieldCandidate] = []
        all_cands.extend(self.detect_candidates(pdf_bytes))
        all_cands.extend(self.detect_vector_candidates(pdf_bytes))
        all_cands.extend(self.detect_text_candidates(pdf_bytes))
        if self.cfg.table_cell_detection_enabled:
            all_cands.extend(self._table_cell_detector.detect(pdf_bytes))
        if self.cfg.bracket_blank_detection_enabled:
            all_cands.extend(self._bracket_blank_detector.detect(pdf_bytes))
        if self.cfg.insertion_point_detection_enabled:
            all_cands.extend(self._insertion_point_detector.detect(pdf_bytes))
        # Legacy OcrFieldDetector removed from production fusion; TextLayer already covers OCR
        # all_cands.extend(self.detect_ocr_candidates(pdf_bytes))  # legacy, not in canonical pipeline

        # Page dimensions for clamping/validation
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            try:
                page_dims: dict[int, tuple[float, float]] | None = {
                    i: (float(doc[i].rect.width), float(doc[i].rect.height)) for i in range(len(doc))
                }
            finally:
                doc.close()
        except Exception:
            page_dims = None

        from app.services.candidate_fusion import fuse_candidates

        return fuse_candidates(all_cands, self.cfg, page_dimensions=page_dims)

    def detect_underscore_fields(
        self, pdf_bytes: bytes,
    ) -> list[dict[str, Any]]:
        """Detect underscore blank fields across all pages of a PDF.

        Args:
            pdf_bytes: Raw PDF file content.

        Raises:
            InvalidPdfError: If the PDF cannot be parsed or processed.

        Returns:
            List of API DTO dicts ready for the frontend.
        """
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except (fitz.FileDataError, fitz.EmptyFileError) as e:
            raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

        try:
            all_dto: list[dict[str, Any]] = []

            for page_num in range(len(doc)):
                page = doc[page_num]
                page_data = page.get_text("rawdict")
                page_height = page.rect.height
                blanks = self._underscore_detector.detect(page_data, page_num)
                all_dto.extend(
                    BlankFieldAdapter.to_api_dto(b, page_height) for b in blanks
                )

            return all_dto
        finally:
            doc.close()

    def detect_dotted_fields(
        self, pdf_bytes: bytes,
    ) -> list[dict[str, Any]]:
        """Detect dotted-blank fields across all pages of a PDF.

        Runs DottedBlankDetector (dot-sequence + thin-line paths) per page
        and normalizes coordinates to PDF standard (origin bottom-left)
        via BlankFieldAdapter.

        Args:
            pdf_bytes: Raw PDF file content.

        Returns:
            List of API DTO dicts ready for the frontend, with
            ``source="DOTTED"`` and ``type="DOTTED_BLANK"``.
        """
        all_dto: list[dict[str, Any]] = []

        for page_idx, (gray, _pw, page_h_pt) in enumerate(
            render_pdf_pages_to_grayscale(pdf_bytes, self.cfg.dpi),
        ):
            blanks = self._dotted_detector.detect(
                gray, page_num=page_idx,
                page_w_pt=_pw, page_h_pt=page_h_pt,
            )
            all_dto.extend(
                BlankFieldAdapter.to_api_dto(b, page_h_pt) for b in blanks
            )

        return all_dto

    def detect_all(
        self, pdf_bytes: bytes,
    ) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        """Detect fields from all pipelines and deduplicate.

        Runs OpenCV visual-line detection, dotted-blank detection,
        text-layer underscore detection, and OCR/vector/text pipelines,
        then removes spatially overlapping duplicates.  When fields overlap
        beyond the IoU threshold, the semantically more precise source is kept
        (ACROFORM > UNDERSCORE > OPENCV > DOTTED > VECTOR > TEXT_CONTEXT > OCR).

        Args:
            pdf_bytes: Raw PDF file content.

        Returns:
            (fields, diagnostics) — deduplicated list of field dicts.
        """
        opencv_fields, opencv_diagnostics = self.detect_fields(pdf_bytes)

        raw_lines: list[dict[str, Any]] = []
        for _cand in getattr(opencv_diagnostics, "candidates", []) or []:
            try:
                _cr = _cand.rect
                raw_lines.append({
                    "page": int(_cand.page),
                    "x0": round(float(_cr.x), 2),
                    "x1": round(float(_cr.x + _cr.width), 2),
                    "y": round(float(_cr.y), 2),
                    "thickness": round(float(_cr.height), 2),
                    "source": "OPENCV",
                    "classifiedAsField": False,
                })
            except Exception:
                continue

        opencv_as_dicts: list[dict[str, Any]] = []
        for f in opencv_fields:
            opencv_as_dicts.append({
                "page": f.page,
                "rect": {
                    "x": f.rect.x,
                    "y": f.rect.y,
                    "width": f.rect.width,
                    "height": f.rect.height,
                },
                "confidence": f.confidence,
                "source": "OPENCV",
            })

        dotted_fields = self.detect_dotted_fields(pdf_bytes)
        underscore_fields = self.detect_underscore_fields(pdf_bytes)

        # Phase 4.6.1: OCR now via TextLayer (DocumentTextService), legacy OcrFieldDetector not in production pipeline
        # Keep ocr_as_dicts empty for diagnostics legacy, not in combined
        ocr_as_dicts: list[dict[str, Any]] = []
        vector_candidates, vector_raw_lines = self._vector_detector.detect_with_raw_lines(pdf_bytes)
        for _line in vector_raw_lines:
            try:
                raw_lines.append({**_line, "classifiedAsField": False})
            except Exception:
                continue
        vector_as_dicts: list[dict[str, Any]] = []
        for c in vector_candidates:
            vector_as_dicts.append({
                "page": c.pageIndex,
                "rect": {
                    "x": c.rect.x,
                    "y": c.rect.y,
                    "width": c.rect.width,
                    "height": c.rect.height,
                },
                "confidence": c.confidence,
                "source": "VECTOR",
            })
        # Phase 4.6.1: TextLayer via DocumentTextService is now canonical source (native+OCR per page)
        # Phase 10: when scan-aware detection is enabled, the TextLayer is
        # computed ONCE and shared between TEXT_CONTEXT enrichment and the
        # scan-aware pipeline (avoids a second OCR pass on scanned pages).
        text_candidates: list[PdfFieldCandidate] = []
        scan_aware_fields: list[dict[str, Any]] = []
        scan_diagnostics: dict[str, Any] = {}
        text_layer = None
        if self.cfg.scan_aware_detection_enabled:
            text_layer = self._document_text_service.extract_pdf(pdf_bytes)
            text_candidates = self._text_context_detector.enrich_layer(text_layer)
            scan_result = self._scan_detector.detect(pdf_bytes, text_layer=text_layer)
            scan_aware_fields = scan_result.fields
            scan_diagnostics = scan_result.diagnostics
            for _sf in scan_aware_fields:
                try:
                    _is_scan_line = (
                        _sf.get("source") == "LINEBLANK"
                        and _sf.get("candidateType") == "HORIZONTAL_LINE"
                    )
                    if _is_scan_line:
                        _sr = _sf.get("rect") or {}
                        raw_lines.append({
                            "page": int(_sf.get("page", 0)),
                            "x0": round(float(_sr.get("x", 0.0)), 2),
                            "x1": round(float(_sr.get("x", 0.0)) + float(_sr.get("width", 0.0)), 2),
                            "y": round(float(_sr.get("y", 0.0)), 2),
                            "thickness": round(float(_sr.get("height", 0.0)), 2),
                            "source": "LINEBLANK",
                            "classifiedAsField": False,
                        })
                except Exception:
                    continue
        else:
            text_candidates = self.detect_text_candidates(pdf_bytes)
        text_as_dicts: list[dict[str, Any]] = []
        for c in text_candidates:
            text_as_dicts.append({
                "page": c.pageIndex,
                "rect": {
                    "x": c.rect.x,
                    "y": c.rect.y,
                    "width": c.rect.width,
                    "height": c.rect.height,
                },
                "confidence": c.confidence,
                "source": "TEXT_CONTEXT",
                "candidateType": c.candidateType,
            })

        # E4.2–E4.4 — independent informal-field heuristics.
        table_cell_fields: list[dict[str, Any]] = []
        if self.cfg.table_cell_detection_enabled:
            table_cell_fields = _candidates_to_field_dicts(
                self._table_cell_detector.detect(pdf_bytes, text_layer=text_layer)
            )
        bracket_fields: list[dict[str, Any]] = []
        if self.cfg.bracket_blank_detection_enabled:
            bracket_fields = _candidates_to_field_dicts(
                self._bracket_blank_detector.detect(pdf_bytes, text_layer=text_layer)
            )
        insertion_fields: list[dict[str, Any]] = []
        if self.cfg.insertion_point_detection_enabled:
            insertion_fields = _candidates_to_field_dicts(
                self._insertion_point_detector.detect(pdf_bytes, text_layer=text_layer)
            )

        # Phase 8: Checkbox detector — vector on all pages, raster ONLY on
        # RASTER/MIXED pages. On DIGITAL pages interactive fields come solely
        # from PDF structure (AcroForm/vector/explicit underscores); the
        # raster OpenCV path is skipped so vector-font glyph cavities
        # (love/doing/oh/before) can never become CHECKBOX frames.
        # Scan-aware LINEBLANK/CHECKBOX already self-gates to RASTER/MIXED
        # inside ScanAwarePdfDetector.detect — this gates the standalone
        # CheckboxDetector raster path to the same page set.
        try:
            _scan_classification = scan_diagnostics.get("page_classification")
        except Exception:
            _scan_classification = None
        raster_allowed, raster_skipped = _raster_allowed_pages(
            pdf_bytes, _scan_classification
        )
        checkbox_candidates = self.detect_checkbox_candidates(
            pdf_bytes, raster_allowed_pages=raster_allowed
        )
        checkbox_as_dicts: list[dict[str, Any]] = []
        for c in checkbox_candidates:
            checkbox_as_dicts.append({
                "page": c.pageIndex,
                "rect": {
                    "x": c.rect.x,
                    "y": c.rect.y,
                    "width": c.rect.width,
                    "height": c.rect.height,
                },
                "confidence": c.confidence,
                "source": "CHECKBOX",
                "type": "CHECKBOX",
                "candidateType": "CHECKBOX",
            })

        # Anti-glyph barrier for ALL CHECKBOX dicts (standard + scan):
        # <10px on any axis or inside/crossing a TextLayer word bbox is
        # dropped before dedup/grouping so digital/mixed pages never show
        # blue frames inside o/u/a. Never raises. Uses only the already
        # shared TextLayer (no extra OCR pass — when the layer is absent,
        # e.g. scan toggle off, the size gate still applies with words=[]).
        # Scan pipeline already filters its own output (idempotent).
        try:
            guard_layer = text_layer
            scale = float(self.cfg.scale)
            filtered_checkboxes: list[dict[str, Any]] = []
            anti_glyph_dropped = 0
            for d in checkbox_as_dicts:
                try:
                    words = _words_for_page(guard_layer, int(d.get("page", 0))) if guard_layer is not None else []
                except Exception:
                    words = []
                if _is_anti_glyph_rejected(d, words, scale):
                    anti_glyph_dropped += 1
                    continue
                filtered_checkboxes.append(d)
            checkbox_as_dicts = filtered_checkboxes
            scan_filtered: list[dict[str, Any]] = []
            for d in scan_aware_fields:
                try:
                    is_cb = (
                        d.get("source") == "CHECKBOX"
                        or d.get("type") == "CHECKBOX"
                        or d.get("candidateType") == "CHECKBOX"
                    )
                except Exception:
                    is_cb = False
                if not is_cb:
                    scan_filtered.append(d)
                    continue
                try:
                    words = _words_for_page(guard_layer, int(d.get("page", 0))) if guard_layer is not None else []
                except Exception:
                    words = []
                if _is_anti_glyph_rejected(d, words, scale):
                    anti_glyph_dropped += 1
                    continue
                scan_filtered.append(d)
            scan_aware_fields = scan_filtered
            scan_diagnostics["anti_glyph_dropped"] = int(anti_glyph_dropped)
        except Exception:
            pass

        # Inject type for line detectors so frontend can distinguish
        for d in opencv_as_dicts:
            d["type"] = "TEXT"
            d["candidateType"] = "HORIZONTAL_LINE"
        for d in dotted_fields:
            # Dotted detector already has type DOTTED_BLANK — map to TEXT for backward compat
            d.setdefault("type", "TEXT")
            d.setdefault("candidateType", "DOTTED")
        for d in underscore_fields:
            d.setdefault("type", "TEXT")
            d.setdefault("candidateType", "INLINE_BLANK")
        for d in vector_as_dicts:
            d["type"] = "TEXT"
            d["candidateType"] = "VECTOR_LINE"
        for d in text_as_dicts:
            d["type"] = "TEXT"
            # keep candidateType from text candidate (INLINE_BLANK)

        combined = (
            opencv_as_dicts
            + dotted_fields
            + underscore_fields
            + vector_as_dicts
            + text_as_dicts
            + table_cell_fields
            + bracket_fields
            + insertion_fields
            + checkbox_as_dicts
            + scan_aware_fields
        )
        # ocr_as_dicts intentionally excluded — legacy OCR not in canonical pipeline (now via TextLayer)
        dedup_diagnostics: dict[str, Any] = {}
        deduplicated = _deduplicate_fields(
            combined,
            iou_threshold=self.cfg.dedup_iou_threshold,
            diagnostics=dedup_diagnostics,
        )

        # Phase 6 — Logical Field Grouping: merge vertically stacked physical lines
        # that are one multi-line answer area. This is after dedup/fusion, not inside detectors.
        # Keep raw dedup count for diagnostics, then produce logical fields for API.
        after_dedup_count = len(deduplicated)

        # Raster guards (photo/colour background + glyph/text contact) for all
        # pixel-derived line candidates.  Applied BEFORE grouping/geometry
        # override so the physical line thickness is still available.
        raster_contexts = build_page_rasters(
            pdf_bytes,
            self.cfg,
            {
                int(f.get("page", -1))
                for f in deduplicated
                if isinstance(f, dict) and f.get("page") is not None
            }
            | {
                int(line.get("page", -1))
                for line in raw_lines
                if isinstance(line, dict) and line.get("page") is not None
            },
        )
        deduplicated, field_guard_stats = filter_graphic_fields(
            deduplicated, raster_contexts
        )

        # Phase 8: CHECKBOX fields are excluded from grouping — they are distinct fields.
        # Separate checkbox and E4 heuristics from line blanks before grouping
        checkbox_fields_for_grouping = [f for f in deduplicated if f.get("source") == "CHECKBOX" or f.get("type") == "CHECKBOX" or f.get("candidateType") == "CHECKBOX"]
        e4_fields_untouched = [
            f for f in deduplicated
            if f not in checkbox_fields_for_grouping and _is_e4_heuristic(f)
        ]
        line_fields_for_grouping = [
            f for f in deduplicated
            if f not in checkbox_fields_for_grouping and not _is_e4_heuristic(f)
        ]
        logical_fields = deduplicated
        grouping_diagnostics: dict[str, Any] = {}
        if self.cfg.logical_grouping_enabled and line_fields_for_grouping:
            # Convert dict fields → PdfFieldCandidate for grouping, then back
            from app.schemas.detection import PdfRect as PdfRectModel
            from app.services.logical_grouping import group_logical_fields as _group_logical
            # need page dims for clamping
            try:
                doc2 = fitz.open(stream=pdf_bytes, filetype="pdf")
                try:
                    page_dims2: dict[int, tuple[float, float]] | None = {
                        i: (float(doc2[i].rect.width), float(doc2[i].rect.height)) for i in range(len(doc2))
                    }
                finally:
                    doc2.close()
            except Exception:
                page_dims2 = None
            candidates_for_grouping: list[PdfFieldCandidate] = []
            for f in line_fields_for_grouping:
                r = f.get("rect", {})
                try:
                    rect = PdfRectModel(x=float(r.get("x", 0)), y=float(r.get("y", 0)), width=float(r.get("width", 0)), height=float(r.get("height", 0)))
                except Exception:
                    continue
                candidates_for_grouping.append(
                    PdfFieldCandidate(
                        pageIndex=int(f.get("page", 0)),
                        rect=rect,
                        candidateType=str(f.get("candidateType") or f.get("source", "UNKNOWN")),
                        sources=[str(f.get("source", "UNKNOWN"))],
                        confidence=float(f.get("confidence", 0.8)),
                        metadata={"source": f.get("source"), "type": f.get("type"), "candidateType": f.get("candidateType")},
                    )
                )
            grouped = _group_logical(candidates_for_grouping, self.cfg, page_dimensions=page_dims2)
            # Back to dict API shape
            grouped_line_dicts: list[dict[str, Any]] = []
            for c in grouped:
                # Reconstruct dict preserving type/candidateType
                # Find original type mapping by matching source? Keep TEXT for lines
                grouped_line_dicts.append({
                    "page": c.pageIndex,
                    "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height},
                    "confidence": c.confidence,
                    "source": c.sources[0] if len(c.sources) == 1 else "+".join(sorted(c.sources)),
                    "type": "TEXT",
                    "candidateType": c.candidateType,
                    # preserve grouping metadata for diagnostics but not required by schema
                    "group_size": c.metadata.get("group_size", 1) if c.metadata.get("logical_group") else 1,
                })
            grouping_diagnostics = {
                "logical_grouping_enabled": True,
                "logical_groups": sum(1 for c in grouped if c.metadata.get("logical_group")),
                "logical_grouped_fields": sum(c.metadata.get("group_size", 1) for c in grouped if c.metadata.get("logical_group")),
                "logical_result_count": len(grouped_line_dicts) + len(e4_fields_untouched) + len(checkbox_fields_for_grouping),
            }
            # Recombine: grouped lines + untouched E4 fields + checkboxes, sorted deterministically
            logical_fields = sorted(
                grouped_line_dicts + e4_fields_untouched + checkbox_fields_for_grouping,
                key=lambda f: (f.get("page", 0), f.get("rect", {}).get("y", 0), f.get("rect", {}).get("x", 0)),
            )
        else:
            grouping_diagnostics = {"logical_grouping_enabled": bool(self.cfg.logical_grouping_enabled), "logical_groups": 0, "logical_result_count": len(logical_fields)}

        # --- Clean Slate Geometry Override ---
        STANDARD_INPUT_HEIGHT = 15.0
        for _field in logical_fields:
            _rect = _field.get("rect") if isinstance(_field, dict) else None
            if isinstance(_rect, dict):
                _ct = _field.get("candidateType") or _field.get("type")
                _src = _field.get("source", "")
                # Phase 8: CHECKBOX geometry must NOT be forced to 15pt
                if _src == "CHECKBOX" or _ct == "CHECKBOX":
                    continue
                _is_line = (
                    _ct in ("HORIZONTAL_LINE", "INLINE_BLANK", "STANDALONE")
                    or _src in ("OPENCV", "UNDERSCORE", "DOTTED", "VECTOR", "TEXT_CONTEXT", "OCR")
                    or _ct in ("TEXT_BLANK", "DOTTED_BLANK", "VECTOR_LINE")
                )
                if _is_line:
                    # 1. Жестко фиксируем высоту для ВСЕХ линий (и OpenCV, и Vector)
                    _rect["height"] = STANDARD_INPUT_HEIGHT
                    # 2. КАТЕГОРИЧЕСКИЙ ЗАПРЕТ на изменение Y — y остается чистой базовой линией
                    # Любые визуальные отступы только на клиенте (CSS)

        # --- Final hard kill-switch (browser DoD) ---
        # Unconditional post-filter directly before return: on pages with
        # native text, drop any CHECKBOX field that is micro-sized (<12pt)
        # or intersects a native word. Independent of toggle state and of
        # which detector path produced the candidate (raster gate, anti-glyph
        # barrier and scan guards all run earlier and can be bypassed when
        # the shared TextLayer is absent). Never raises; fail-open.
        kill_micro = 0
        kill_text = 0
        try:
            _kill_pages, _kill_words = _kill_switch_native_words(pdf_bytes)
            if _kill_pages:
                _kept_fields: list[dict[str, Any]] = []
                for _f in logical_fields:
                    try:
                        _is_cb = (
                            _f.get("source") == "CHECKBOX"
                            or _f.get("type") == "CHECKBOX"
                            or _f.get("candidateType") == "CHECKBOX"
                        )
                        _pg = int(_f.get("page", -1))
                    except Exception:
                        _is_cb = False
                        _pg = -1
                    if _is_cb and _pg in _kill_pages:
                        _verdict = _is_kill_switch_rejected(
                            _f, _kill_words.get(_pg, [])
                        )
                        if _verdict == "micro":
                            kill_micro += 1
                            continue
                        if _verdict == "text":
                            kill_text += 1
                            continue
                    _kept_fields.append(_f)
                logical_fields = _kept_fields
        except Exception:
            pass

        # --- E4.5 LONG_LINE precision filter (decorative separators/headings) ---
        long_line_filtered = 0
        if self.cfg.long_line_decorative_filter_enabled:
            try:
                _before_long = len(logical_fields)
                logical_fields = filter_decorative_long_lines(
                    logical_fields, pdf_bytes, self.cfg
                )
                long_line_filtered = max(0, _before_long - len(logical_fields))
            except Exception:
                long_line_filtered = 0

        # --- E4.1 contract enrichment: candidateType + baseline metadata ---
        # Additive only: field filtering/geometry rules above are untouched.
        for _f in logical_fields:
            if not isinstance(_f, dict):
                continue
            _rect = _f.get("rect") if isinstance(_f.get("rect"), dict) else None
            _is_checkbox = (
                _f.get("source") == "CHECKBOX"
                or _f.get("type") == "CHECKBOX"
                or _f.get("candidateType") == "CHECKBOX"
            )
            if not _f.get("candidateType"):
                _f["candidateType"] = str(_f.get("type") or _f.get("source") or "UNKNOWN")
            if _is_checkbox:
                _f["baseline"] = None
                continue
            if _rect is not None:
                try:
                    _rx = float(_rect.get("x", 0.0))
                    _rw = float(_rect.get("width", 0.0))
                    _ry = float(_rect.get("y", 0.0))
                    _f["baseline"] = {
                        "x0": round(_rx, 2),
                        "x1": round(_rx + _rw, 2),
                        "y": round(_ry, 2),
                    }
                except Exception:
                    _f["baseline"] = None
            else:
                _f["baseline"] = None

        # Apply the same raster guards to missed raw-line suggestions so photo
        # edges and lines drawn through glyphs never become green suggestions.
        raw_lines, raw_guard_stats = filter_raw_lines(raw_lines, raster_contexts)

        # Classify raw lines against the final logical fields (best-effort).
        for _line in raw_lines:
            try:
                _p = int(_line.get("page", -1))
                _lx0 = float(_line.get("x0", 0.0))
                _lx1 = float(_line.get("x1", 0.0))
                _ly = float(_line.get("y", 0.0))
            except Exception:
                continue
            _matched = False
            for _f in logical_fields:
                if not isinstance(_f, dict):
                    continue
                if int(_f.get("page", -1)) != _p:
                    continue
                if (
                    _f.get("source") == "CHECKBOX"
                    or _f.get("type") == "CHECKBOX"
                    or _f.get("candidateType") == "CHECKBOX"
                ):
                    continue
                _fr = _f.get("rect") if isinstance(_f.get("rect"), dict) else None
                if not _fr:
                    continue
                try:
                    _fx0 = float(_fr.get("x", 0.0))
                    _fx1 = _fx0 + float(_fr.get("width", 0.0))
                    _fy = float(_fr.get("y", 0.0))
                    _fh = float(_fr.get("height", 0.0))
                except Exception:
                    continue
                _min_w = min(max(0.0, _lx1 - _lx0), max(0.0, _fx1 - _fx0))
                if _min_w <= 0:
                    continue
                _inter = max(0.0, min(_lx1, _fx1) - max(_lx0, _fx0))
                if (_inter / _min_w) < 0.5:
                    continue
                if (_fy - 4.0) <= _ly <= (_fy + _fh + 4.0):
                    _matched = True
                    break
            _line["classifiedAsField"] = bool(_matched)

        raw_lines.sort(key=lambda l: (int(l.get("page", 0)), float(l.get("y", 0.0)), float(l.get("x0", 0.0)), str(l.get("source", ""))))

        # Merge diagnostics (include new pipelines for observability)
        diagnostics: dict[str, Any] = {
            "opencv_raw": len(opencv_as_dicts),
            "dotted_raw": len(dotted_fields),
            "underscore_raw": len(underscore_fields),
            "vector_raw": len(vector_as_dicts),
            "text_context_raw": len(text_as_dicts),
            "table_cell_raw": len(table_cell_fields),
            "bracket_blank_raw": len(bracket_fields),
            "insertion_point_raw": len(insertion_fields),
            "long_line_filtered": int(long_line_filtered),
            "raster_guard_background_dropped": int(
                field_guard_stats.background_dropped
                + raw_guard_stats.background_dropped
            ),
            "raster_guard_glyph_dropped": int(
                field_guard_stats.glyph_dropped + raw_guard_stats.glyph_dropped
            ),
            "ocr_raw": len(ocr_as_dicts),
            "checkbox_raw": len(checkbox_as_dicts),
            "combined_raw": len(combined),
            "after_dedup": after_dedup_count,
            "after_grouping": len(logical_fields),
            "checkbox_fields": sum(1 for f in logical_fields if f.get("source") == "CHECKBOX" or f.get("type") == "CHECKBOX"),
            "text_fields_final": sum(1 for f in logical_fields if f.get("type") == "TEXT"),
            # DIGITAL raster ban observability: which pages were allowed into
            # the raster checkbox path vs skipped as DIGITAL.
            "checkbox_raster_allowed_pages": sorted(raster_allowed),
            "checkbox_raster_skipped_digital_pages": list(raster_skipped),
            # Final kill-switch observability (post-filter before return).
            "kill_switch_dropped": int(kill_micro + kill_text),
            "kill_switch_micro": int(kill_micro),
            "kill_switch_text": int(kill_text),
            **dedup_diagnostics,
            **grouping_diagnostics,
            **scan_diagnostics,
            # Internal side-channel consumed (and popped) by API endpoints to
            # populate DetectionResponse.lines without changing detect_all's
            # public (fields, diagnostics) return contract.
            "_raw_lines": raw_lines,
        }

        return logical_fields, diagnostics
