"""IMAGE TEXT_FIELD detector — geometry-first line/blank structures (Stage 4).

Production detector for thin TEXT_FIELD blanks on raster worksheets. It does
NOT depend on the ML (RTMDet) provider: a TEXT_FIELD on a worksheet is a
geometric document structure (solid horizontal line, underscore run,
dashed/fragmented line), not a generic object-detection box.

Reused (no duplication):
    - ``app.detector.geometry.find_line_contours`` /
      ``extract_candidates`` — adaptive binarization, horizontal morphology,
      raw geometric gates (min length, max width ratio, aspect, margins).
    - ``app.detector.config.DetectorConfig`` thresholds — no new config, no
      PDF behavior change.
    - ``app.detectors.image.base.ImageFieldDetector`` /
      ``ImageFieldCandidate`` protocol and candidate model — no parallel
      format, no new coordinate system.

New (IMAGE-only, this module):
    - dashed/fragmented collinear segment merging with gap regularity;
    - T-junction / table-grid suppression via the vertical mask;
    - multi-evidence scoring (relative length, aspect, ink continuity,
      clearance) instead of a binary rule;
    - glyph / border / decorative suppression on top of the shared gates.

Coordinate contract (unchanged): candidates are returned in detection-page
points, bottom-left origin — the same space as the OpenCV provider. The
engine maps them to original image pixels (top-left origin).

All thresholds are scale-aware: either taken from ``DetectorConfig`` (pt ×
scale) or expressed relative to the page / candidate size. No absolute pixel
constants, no filename / text / layout / fixture knowledge.
"""
from __future__ import annotations

import logging
import math

import cv2
import numpy as np

from app.detector.config import DetectorConfig
from app.detector.geometry import extract_candidates, find_line_contours
from app.detectors.base import PdfFieldCandidate
from app.detectors.image.base import ImageFieldCandidate, ImageFieldDetector
from app.schemas.detection import PdfRect

logger = logging.getLogger(__name__)

# ----------------------------------------------------------------------
# Module-level evidence weights and gates.
#
# IMAGE-only constants (same pattern as app/detectors/image/rules.py).
# Relative where possible; pt-based gates reuse DetectorConfig semantics.
# ----------------------------------------------------------------------

# Raw thickness killer (pt) — mirrors PdfBlankDetector: printed lines are
# 1-3pt; anything thicker is a glyph blob / filled block, not a line blank.
TEXT_FIELD_MAX_THICKNESS_PT = 5.0

# Dashed/fragmented path: maximum bridgeable collinear gap, relative to the
# detection page width (scale-aware). Dashes separated by more than this are
# independent structures, not one logical blank.
TEXT_FIELD_MAX_MERGE_GAP_RATIO = 0.03

# Dashed path: minimum total extent of a merged line, relative to page width.
TEXT_FIELD_MIN_MERGED_WIDTH_RATIO = 0.05

# Dashed evidence: ink coverage along the merged row must look fragmented
# (not solid — solid is covered by the solid path; not noise either).
TEXT_FIELD_DASHED_MIN_COVERAGE = 0.20
TEXT_FIELD_DASHED_MAX_COVERAGE = 0.92

# Solid evidence: ink coverage along the center row of the fused mask.
# Below this the "line" is noise / JPEG smear, not a printed stroke.
TEXT_FIELD_SOLID_MIN_COVERAGE = 0.40

# Clearance evidence: dark-pixel density allowed in the band above the line.
# Mirrors cfg.max_clearance_dark_pixel_density semantics (dense text directly
# above + below means embedded paragraph fragment, not a blank).
TEXT_FIELD_MAX_CLEARANCE_DENSITY = 0.35

# Minimum empty clearance above the line (pt). Inline blanks ("Name: ___")
# may sit on a text baseline, so this is a soft evidence term, not a hard
# reject — except for candidates fully embedded in dense text on both sides.
TEXT_FIELD_MIN_CLEARANCE_PT = 2.0

# Border suppression: candidates spanning almost the full page width are
# structural rules / page borders, not answer fields. extract_candidates
# already caps at cfg.max_line_width_ratio; merged dashed lines re-check it.

# Glyph-body contact: dense ink immediately above OR below the candidate's
# own x-range means the "line" is the aligned edge of glyph bodies (text
# baseline / x-height topline), not a printed rule. True blanks have empty
# space directly above/below their extent (labels sit to the side).
TEXT_FIELD_MAX_IMMEDIATE_BAND_DENSITY = 0.25

# Horizontal embedding (short candidates only): a short straight fragment
# with dense text on BOTH sides is a math/text glyph ('-', '='), not a
# blank. Standalone short blanks have at least one empty side.
TEXT_FIELD_SHORT_EMBED_MAX_LEN_PT = 80.0
TEXT_FIELD_SIDE_DENSE_DENSITY = 0.10

# Two-sided edge context (GAP-1: structural panel edges vs answer blanks).
# Dark-ink gates (<200) are blind to light panel tints (peach/lavender/mint
# read as "empty"), so a panel border stroke can score like a blank.
# Measured on the real hard negative (Stage 4.1): the page-paper median is
# NOT white (240 after illumination normalization) while individual panels
# sit on both sides of it (peach ~228, purple/green ~236-246) — so no
# single paper-relative "fill" threshold can separate them. What DOES
# separate a structural boundary is two-sided DISSIMILARITY: the immediate
# windows above AND below are both flat (low std) but clearly different
# means (a visible step). A real blank always breaks this pattern: a text /
# photo side has high variance, and a paper side matches the other paper
# side (no step). Only the immediate window is tested (never extended):
# a highlight bar or panel further away with a paper gap in between keeps
# asymmetric valid blanks (text-above/blank-below, highlight-above-blank).
# Windows scale with stroke thickness (no absolute px, no color knowledge,
# no layout knowledge). Known limitation: a blank printed directly on a
# shaded answer zone (tint step on one side, paper-like on the other with
# no gap) is indistinguishable from a panel edge and is rejected.
TEXT_FIELD_EDGE_WINDOW_THICK_RATIO = 4.0
TEXT_FIELD_EDGE_WINDOW_MIN_PX = 8
TEXT_FIELD_EDGE_MAX_UNIFORM_STD = 6.0
TEXT_FIELD_EDGE_MIN_MEAN_STEP = 8.0

# Table suppression: vertical-mask energy inside the candidate interior
# (excluding endpoint zones) above this fraction means a table grid
# intersection (T-junction), not an answer blank.
TEXT_FIELD_MAX_VERTICAL_OVERLAP = 0.15


def _column_profile(binary: np.ndarray, x: int, y: int, w: int, h: int) -> tuple[float, float, float]:
    """Column ink profile of a bbox on the binary mask.

    Returns ``(column_coverage, thickness_px, straight_rms)``:

    - column_coverage: fraction of bbox columns with >= 1 ink pixel;
    - thickness_px: mean ink pixels per column (area-based thickness,
      rotation-tolerant);
    - straight_rms: RMS residual of per-column ink centroids from their
      least-squares line. A printed rule — even slightly rotated or
      JPEG-degraded — is straight (rms ~ 1px). A text row merged by
      morphology has the same coverage/thickness but its centroids jump
      across glyph shapes (rms >> 2px) and must be rejected as glyph noise.

    Column-based (not center-row-based) so slightly rotated lines still
    score: a rotated solid line covers ~all columns even though no single
    row spans the full width.
    """
    try:
        ih, iw = binary.shape[:2]
        x0 = max(0, x)
        x1 = min(iw, x + w)
        y0 = max(0, y)
        y1 = min(ih, y + h)
        if x1 <= x0 or y1 <= y0:
            return 0.0, 0.0, float("inf")
        roi = binary[y0:y1, x0:x1]
        if roi.size == 0:
            return 0.0, 0.0, float("inf")
        ink = roi > 0
        per_col = np.count_nonzero(ink, axis=0)
        has = per_col > 0
        coverage = float(np.count_nonzero(has)) / float(roi.shape[1])
        thickness = float(np.sum(per_col)) / float(roi.shape[1])
        n = int(np.count_nonzero(has))
        if n < 3:
            return coverage, thickness, float("inf")
        ys = np.arange(roi.shape[0], dtype=float)
        try:
            centroids = (ink.astype(float).T @ ys) / np.maximum(per_col, 1)
        except Exception:
            return coverage, thickness, float("inf")
        xs = np.nonzero(has)[0].astype(float)
        yc = centroids[has]
        x_mean = float(xs.mean())
        y_mean = float(yc.mean())
        denom = float(((xs - x_mean) ** 2).sum())
        slope = float(((xs - x_mean) * (yc - y_mean)).sum() / denom) if denom > 0 else 0.0
        resid = yc - (y_mean + slope * (xs - x_mean))
        rms = float(np.sqrt((resid ** 2).mean()))
        return coverage, thickness, rms
    except Exception:
        return 0.0, 0.0, float("inf")


# A printed rule is straight: per-column ink centroids follow a line with
# RMS residual well under 1px. Measured separation (synthetic, all scales):
# true lines (solid / 1-degree-rotated / low-contrast / JPEG-q60 / 0.5x):
# rms 0.00-0.28; aligned glyph edges (text baselines/toplines fused by
# morphology, 1x and 0.5x): rms 0.97-2.06. Gate at 0.6 keeps ~2x margin on
# both sides. Text rows merged by morphology jump across glyph shapes and
# are glyph noise, not blanks.
TEXT_FIELD_MAX_STRAIGHT_RMS_PX = 0.6


def _band_density(gray: np.ndarray, x: int, y0: int, x1: int, y1: int, thresh: int = 200) -> float:
    """Dark-pixel density of a gray band (clearance measurement)."""
    try:
        h, w = gray.shape[:2]
        x = max(0, min(x, w))
        x1 = max(0, min(x1, w))
        y0 = max(0, min(y0, h))
        y1 = max(0, min(y1, h))
        if x1 <= x or y1 <= y0:
            return 0.0
        band = gray[y0:y1, x:x1]
        if band.size == 0:
            return 0.0
        return float(np.sum(band < thresh)) / float(band.size)
    except Exception:
        return 0.0


def _vertical_overlap(vertical_mask: np.ndarray, x: int, y: int, w: int, h: int, end_zone_ratio: float) -> float:
    """Fraction of candidate bbox columns carrying vertical-mask energy in
    the interior (endpoint zones excluded — line caps may touch text)."""
    try:
        ih, iw = vertical_mask.shape[:2]
        x0 = max(0, x)
        x1 = min(iw, x + w)
        y0 = max(0, y)
        y1 = min(ih, y + h)
        if x1 <= x0 or y1 <= y0:
            return 0.0
        roi = vertical_mask[y0:y1, x0:x1]
        if roi.size == 0:
            return 0.0
        zx = int(round(w * end_zone_ratio))
        if zx * 2 >= roi.shape[1]:
            interior = roi
        else:
            interior = roi[:, zx : roi.shape[1] - zx]
        col_energy = np.count_nonzero(interior, axis=0) > 0
        return float(np.count_nonzero(col_energy)) / float(max(1, interior.shape[1]))
    except Exception:
        return 0.0


def _window_stats(gray: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> tuple[float, float, bool]:
    """Mean/std/validity of a context window (grayscale, color-blind).

    Returns (mean, std, ok); ok=False on any degenerate/empty window
    (fail-open: missing context never rejects).
    """
    try:
        h, w = gray.shape[:2]
        x0 = max(0, x0)
        y0 = max(0, y0)
        x1 = min(w, x1)
        y1 = min(h, y1)
        if x1 <= x0 or y1 <= y0:
            return 0.0, 0.0, False
        win = gray[y0:y1, x0:x1].astype(float)
        if win.size < 16:
            return 0.0, 0.0, False
        return float(win.mean()), float(win.std()), True
    except Exception:
        return 0.0, 0.0, False


class LineBlankImageFieldDetector:
    """Specialized IMAGE TEXT_FIELD provider (geometry-first).

    Implements :class:`ImageFieldDetector`. Returns candidates with
    ``candidateType="HORIZONTAL_LINE"`` and ``sources=["LINEBLANK"]`` so the
    existing engine mapping (→ ``type="TEXT"``), ``_deduplicate_fields``
    (IoU / cross-source, CHECKBOX-isolated) and logical grouping apply
    unchanged — no parallel final-selection pipeline, no fusion contract
    change. Overlaps with OPENCV/DOTTED resolve to the existing providers
    (dedup priority); this provider adds recall where they miss.
    """

    provider_id: str = "lineblank"

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()

    # ------------------------------------------------------------------
    def detect(self, page) -> list[ImageFieldCandidate]:
        """Detect TEXT_FIELD line blanks on one page (never raises)."""
        try:
            cands, _ = self.detect_with_diagnostics(page)
            return cands
        except Exception as e:
            logger.debug("lineblank provider failed page %s: %s", getattr(page, "page_index", "?"), e)
            return []

    def detect_with_diagnostics(self, page) -> tuple[list[ImageFieldCandidate], dict]:
        """Candidates + stats (mirrors OpenCV provider diagnostics shape)."""
        stats: dict = {"LINEBLANK": 0, "LINEBLANK_SOLID": 0, "LINEBLANK_DASHED": 0}
        try:
            gray = page.image
            if gray is None or getattr(gray, "size", 0) == 0:
                return [], stats
            if gray.ndim != 2:
                return [], stats
            cands = self._detect_page(
                gray,
                page.page_index,
                page.page_width_pt,
                page.page_height_pt,
            )
            stats["LINEBLANK"] = len(cands)
            stats["LINEBLANK_SOLID"] = sum(1 for c in cands if (c.metadata or {}).get("line_profile") == "SOLID")
            stats["LINEBLANK_DASHED"] = sum(1 for c in cands if (c.metadata or {}).get("line_profile") == "DASHED")
            return cands, stats
        except Exception as e:
            logger.debug("lineblank detection failed: %s", e)
            return [], stats

    # ------------------------------------------------------------------
    def _detect_page(
        self,
        gray: np.ndarray,
        page_idx: int,
        page_w_pt: float,
        page_h_pt: float,
    ) -> list[ImageFieldCandidate]:
        cfg = self.cfg
        scale = float(cfg.scale)
        img_h, img_w = gray.shape[:2]
        if img_h <= 0 or img_w <= 0 or scale <= 0:
            return []

        v_len_px = max(1, int(round(cfg.vertical_min_line_len_pt * scale)))
        h_len_px = max(1, int(round(cfg.min_line_length_pt * scale)))

        horizontal, vertical = find_line_contours(
            gray,
            cfg.adaptive_block_size,
            cfg.adaptive_c,
            v_kernel_len=v_len_px,
            h_min_len_px=h_len_px,
        )
        # Fused binary mask (same binarization the morphology used) for
        # continuity evidence.
        binary = cv2.adaptiveThreshold(
            gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY_INV, cfg.adaptive_block_size, cfg.adaptive_c,
        )

        out: list[ImageFieldCandidate] = []

        # --- Solid path: shared raw pool + evidence validation -----------
        raw = extract_candidates(
            horizontal, vertical, scale, page_w_pt, page_h_pt,
            min_length_pt=cfg.min_line_length_pt,
            max_width_ratio=cfg.max_line_width_ratio,
            min_aspect_ratio=cfg.min_aspect_ratio,
            margin_ratio=cfg.page_margin_ratio,
        )
        for cand in raw:
            built = self._validate_solid(
                binary, vertical, gray, cand, page_idx, page_w_pt, page_h_pt, scale,
            )
            if built is not None:
                out.append(built)

        # --- Dashed/fragmented path: wider gap bridging + merge ---------
        for cand in self._dashed_candidates(binary, gray, page_idx, page_w_pt, page_h_pt, scale):
            out.append(cand)

        # Per-page IoU dedup inside this provider (same 0.25 spirit as the
        # color-edge path): one physical line -> one candidate before the
        # engine-level _deduplicate_fields sees the pool.
        return self._dedup_provider(out)

    # ------------------------------------------------------------------
    def _evidence_score(
        self,
        len_pt: float, aspect: float, coverage: float,
        clearance_above_pt: float, density_above: float,
        page_w_pt: float,
    ) -> float:
        """Multi-evidence confidence in [0,1] (no binary rule)."""
        # Length evidence: relative to page width (universal across scales).
        rel_len = len_pt / max(1.0, page_w_pt)
        s_len = max(0.0, min(1.0, rel_len / 0.30))
        # Aspect evidence: line-like vs blob-like.
        s_aspect = max(0.0, min(1.0, (aspect - 6.0) / 24.0))
        # Structure evidence: ink continuity along the row.
        s_cont = max(0.0, min(1.0, coverage))
        # Context evidence: clearance above the line.
        if density_above > TEXT_FIELD_MAX_CLEARANCE_DENSITY:
            s_clear = 0.0
        else:
            s_clear = max(0.0, min(1.0, clearance_above_pt / 9.8))
            s_clear = max(s_clear, 0.35)  # inline blanks may sit on baselines
        score = 0.35 * s_len + 0.20 * s_aspect + 0.30 * s_cont + 0.15 * s_clear
        return max(0.0, min(1.0, score))

    # ------------------------------------------------------------------
    def _clearance_above(self, gray: np.ndarray, x: int, y: int, w: int, scale: float) -> tuple[float, float]:
        """Scan upward for the first dark row; return (clearance_pt, density)."""
        cfg = self.cfg
        max_scan_px = max(1, int(round(cfg.max_clearance_scan_pt * scale)))
        y_start = max(0, y - max_scan_px)
        strip_h = y - y_start
        density = _band_density(gray, x, y_start, x + w, y, cfg.clearance_dark_pixel_threshold)
        if strip_h <= 0:
            return 0.0, density
        try:
            h, iw = gray.shape[:2]
            x0 = max(0, x)
            x1 = min(iw, x + w)
            if x1 <= x0:
                return 0.0, density
            strip = gray[y_start:y, x0:x1]
            dark_rows = np.sum(strip < cfg.clearance_dark_pixel_threshold, axis=1)
            row_thresh = max(1.0, (x1 - x0) * cfg.clearance_row_density_threshold)
            clearance_px = strip_h
            for i in range(strip_h - 1, -1, -1):
                if dark_rows[i] > row_thresh:
                    clearance_px = (strip_h - 1) - i
                    break
            else:
                clearance_px = strip_h
            return float(clearance_px) / scale, density
        except Exception:
            return 0.0, density

    # ------------------------------------------------------------------
    def _glyph_contact_reject(self, gray: np.ndarray, x: int, y: int, w: int, h: int, len_pt: float) -> bool:
        """True when the candidate touches glyph bodies (not a free rule).

        Two universal contact tests, both scale-aware and content-blind:

        1. vertical contact: dense ink in the immediate band above OR below
           the candidate's own x-range → aligned glyph edge (baseline /
           topline), not a printed blank;
        2. horizontal embedding (short candidates only): dense ink on BOTH
           sides → math/text glyph ('-', '=') embedded in a text row.
        """
        try:
            cfg = self.cfg
            band_h = max(6, 2 * h)
            above = _band_density(gray, x, y - band_h, x + w, y, cfg.clearance_dark_pixel_threshold)
            below = _band_density(gray, x, y + h, x + w, y + h + band_h, cfg.clearance_dark_pixel_threshold)
            if max(above, below) > TEXT_FIELD_MAX_IMMEDIATE_BAND_DENSITY:
                return True
            if len_pt < TEXT_FIELD_SHORT_EMBED_MAX_LEN_PT:
                side_w = max(4, w // 2)
                pad = band_h // 2
                left = _band_density(gray, x - side_w, y - pad, x, y + h + pad, cfg.clearance_dark_pixel_threshold)
                ih, iw = gray.shape[:2]
                right = _band_density(gray, x + w, y - pad, min(iw, x + w + side_w), y + h + pad, cfg.clearance_dark_pixel_threshold)
                if left > TEXT_FIELD_SIDE_DENSE_DENSITY and right > TEXT_FIELD_SIDE_DENSE_DENSITY:
                    return True
            return False
        except Exception:
            return False

    # ------------------------------------------------------------------
    def _panel_sandwich_reject(
        self, gray: np.ndarray, x: int, y: int, w: int, h: int, thick_px: float,
    ) -> bool:
        """True when the candidate is a structural boundary, not a blank.

        Rejects only the symmetric pattern: the immediate windows above AND
        below are both flat (uniform tint/paper, no text/photo texture) but
        differ by a visible step — i.e. the stroke separates two distinct
        regions (panel/panel, panel/gutter, tint/paper-edge). A real blank
        always breaks the pattern: a text or photo side is non-uniform, and
        two paper sides have no step. Highlight bars or panels further away
        (paper gap inside the immediate window) keep asymmetric valid
        blanks. Windows scale with stroke thickness; grayscale only.
        """
        try:
            ih, iw = gray.shape[:2]
            win_h = max(TEXT_FIELD_EDGE_WINDOW_MIN_PX, int(round(TEXT_FIELD_EDGE_WINDOW_THICK_RATIO * max(1.0, thick_px))))
            x0 = max(0, x)
            x1 = min(iw, x + w)
            if x1 <= x0:
                return False
            mean_a, std_a, ok_a = _window_stats(gray, x0, y - win_h, x1, y)
            mean_b, std_b, ok_b = _window_stats(gray, x0, y + h, x1, y + h + win_h)
            if not (ok_a and ok_b):
                return False
            if std_a > TEXT_FIELD_EDGE_MAX_UNIFORM_STD or std_b > TEXT_FIELD_EDGE_MAX_UNIFORM_STD:
                return False
            return abs(mean_a - mean_b) > TEXT_FIELD_EDGE_MIN_MEAN_STEP
        except Exception:
            return False

    # ------------------------------------------------------------------
    def _validate_solid(
        self, binary: np.ndarray, vertical: np.ndarray, gray: np.ndarray,
        cand: dict, page_idx: int, page_w_pt: float, page_h_pt: float, scale: float,
    ) -> ImageFieldCandidate | None:
        cfg = self.cfg
        x, y, w, h = int(cand["xpx"]), int(cand["ypx"]), int(cand["wpx"]), int(cand["hpx"])
        len_pt = w / scale
        aspect = w / max(1, h)
        coverage, thick_px, straight_rms = _column_profile(binary, x, y, w, h)
        thick_pt = thick_px / scale
        if thick_pt > TEXT_FIELD_MAX_THICKNESS_PT:
            return None
        # Glyph-noise suppression: merged text rows share coverage/thickness
        # with rules but are not straight.
        if not straight_rms <= TEXT_FIELD_MAX_STRAIGHT_RMS_PX:
            return None
        # Glyph-body contact: aligned glyph edges and embedded math glyphs.
        if self._glyph_contact_reject(gray, x, y, w, h, len_pt):
            return None
        # Structural panel boundary: filled tint on both sides (GAP-1).
        if self._panel_sandwich_reject(gray, x, y, w, h, thick_px):
            return None
        # Table-grid suppression: vertical energy through the interior.
        if _vertical_overlap(vertical, x, y, w, h, float(cfg.endpoint_zone_ratio)) > TEXT_FIELD_MAX_VERTICAL_OVERLAP:
            return None
        if coverage < TEXT_FIELD_SOLID_MIN_COVERAGE:
            return None
        clearance_pt, density = self._clearance_above(gray, x, y, w, scale)
        # Embedded paragraph fragment: dense text directly above AND below.
        below = _band_density(gray, x, y + h, x + w, y + h + max(1, int(round(TEXT_FIELD_MIN_CLEARANCE_PT * scale))), cfg.clearance_dark_pixel_threshold)
        if density > TEXT_FIELD_MAX_CLEARANCE_DENSITY and below > TEXT_FIELD_MAX_CLEARANCE_DENSITY:
            return None
        conf = self._evidence_score(len_pt, aspect, coverage, clearance_pt, density, page_w_pt)
        if conf < 0.50:
            return None
        return self._to_candidate(x, y, w, h, scale, page_idx, page_h_pt, conf, "SOLID", {
            "length_pt": round(len_pt, 2),
            "thickness_pt": round(thick_pt, 2),
            "aspect": round(aspect, 2),
            "coverage": round(coverage, 3),
            "clearance_pt": round(clearance_pt, 2),
        })

    # ------------------------------------------------------------------
    def _dashed_candidates(
        self, binary: np.ndarray, gray: np.ndarray,
        page_idx: int, page_w_pt: float, page_h_pt: float, scale: float,
    ) -> list[ImageFieldCandidate]:
        """Bridge wider gaps, extract segment rows, merge collinear runs."""
        cfg = self.cfg
        img_h, img_w = binary.shape[:2]
        gap_px = max(15, int(round(img_w * TEXT_FIELD_MAX_MERGE_GAP_RATIO)))
        try:
            bridge = cv2.getStructuringElement(cv2.MORPH_RECT, (gap_px, 1))
            bridged = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, bridge)
        except Exception:
            return []
        min_extent_px = max(
            int(round(cfg.min_line_length_pt * scale)),
            int(round(img_w * TEXT_FIELD_MIN_MERGED_WIDTH_RATIO)),
        )
        try:
            open_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(1, min_extent_px), 1))
            dash_mask = cv2.morphologyEx(bridged, cv2.MORPH_OPEN, open_kernel)
        except Exception:
            return []
        contours, _ = cv2.findContours(dash_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        max_w_px = page_w_pt * float(cfg.max_line_width_ratio) * scale
        margin_x_px = page_w_pt * float(cfg.page_margin_ratio) * scale
        margin_y_px = page_h_pt * float(cfg.page_margin_ratio) * scale
        out: list[ImageFieldCandidate] = []
        for cnt in contours:
            x, y, w, h = cv2.boundingRect(cnt)
            if w < min_extent_px or w > max_w_px:
                continue
            if (w / max(1, h)) < float(cfg.min_aspect_ratio):
                continue
            if x < margin_x_px or (x + w) > (img_w - margin_x_px):
                continue
            if y < margin_y_px or (y + h) > (img_h - margin_y_px):
                continue
            coverage, thick_px, straight_rms = _column_profile(binary, x, y, w, h)
            thick_pt = thick_px / scale
            if thick_pt > TEXT_FIELD_MAX_THICKNESS_PT:
                continue
            if not straight_rms <= TEXT_FIELD_MAX_STRAIGHT_RMS_PX:
                continue
            len_pt = w / scale
            if self._glyph_contact_reject(gray, x, y, w, h, len_pt):
                continue
            if self._panel_sandwich_reject(gray, x, y, w, h, thick_px):
                continue
            if not (TEXT_FIELD_DASHED_MIN_COVERAGE <= coverage <= TEXT_FIELD_DASHED_MAX_COVERAGE):
                continue
            aspect = w / max(1, h)
            clearance_pt, density = self._clearance_above(gray, x, y, w, scale)
            conf = self._evidence_score(len_pt, aspect, coverage, clearance_pt, density, page_w_pt)
            if conf < 0.50:
                continue
            out.append(self._to_candidate(x, y, w, h, scale, page_idx, page_h_pt, conf, "DASHED", {
                "length_pt": round(len_pt, 2),
                "thickness_pt": round(thick_pt, 2),
                "aspect": round(aspect, 2),
                "coverage": round(coverage, 3),
                "clearance_pt": round(clearance_pt, 2),
            }))
        return out

    # ------------------------------------------------------------------
    def _to_candidate(
        self, x: int, y: int, w: int, h: int, scale: float,
        page_idx: int, page_h_pt: float, conf: float, profile: str, extra: dict,
    ) -> ImageFieldCandidate:
        x_pt = x / scale
        w_pt = w / scale
        h_pt = h / scale
        y_pt = page_h_pt - ((y + h) / scale)
        rect = PdfRect(
            x=round(x_pt, 2), y=round(y_pt, 2),
            width=round(w_pt, 2), height=round(h_pt, 2),
        )
        return PdfFieldCandidate(
            pageIndex=page_idx,
            rect=rect,
            candidateType="HORIZONTAL_LINE",
            sources=["LINEBLANK"],
            confidence=float(round(max(0.0, min(1.0, conf)), 3)),
            metadata={"detector": "lineblank-text-field", "line_profile": profile, **extra},
        )

    # ------------------------------------------------------------------
    @staticmethod
    def _dedup_provider(cands: list[ImageFieldCandidate]) -> list[ImageFieldCandidate]:
        """Provider-internal IoU dedup: one physical line -> one candidate."""
        if len(cands) <= 1:
            return sorted(cands, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))
        ordered = sorted(cands, key=lambda c: (-c.confidence, c.rect.x, c.rect.y))
        kept: list[ImageFieldCandidate] = []
        for cand in ordered:
            ra = (cand.rect.x, cand.rect.y, cand.rect.width, cand.rect.height)
            drop = False
            for ex in kept:
                if ex.pageIndex != cand.pageIndex:
                    continue
                rb = (ex.rect.x, ex.rect.y, ex.rect.width, ex.rect.height)
                ix0, iy0 = max(ra[0], rb[0]), max(ra[1], rb[1])
                ix1, iy1 = min(ra[0] + ra[2], rb[0] + rb[2]), min(ra[1] + ra[3], rb[1] + rb[3])
                inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
                union = ra[2] * ra[3] + rb[2] * rb[3] - inter
                if union > 0 and inter / union > 0.25:
                    drop = True
                    break
            if not drop:
                kept.append(cand)
        return sorted(kept, key=lambda c: (c.pageIndex, c.rect.x, c.rect.y))


def _finite_rect(rect: PdfRect) -> bool:
    return all(math.isfinite(v) for v in (rect.x, rect.y, rect.width, rect.height))
