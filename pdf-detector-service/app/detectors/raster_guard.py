"""Raster background / glyph guards for graphic line candidates.

Two generalized checks for detector candidates that come from rendered page
pixels (OPENCV, LINEBLANK, DOTTED, VECTOR):

1. Paper-background gate: an answer blank lives on a light, low-saturation,
   relatively uniform background. Candidates inside a colour photograph,
   coloured banner, or on a photo/paper boundary are rejected using the RGB
   render around the line (above + below): high neutral-light fraction, high
   mean brightness, low HSV saturation.  This is content-blind and has no
   document-specific coordinates.

2. Glyph-contact gate: a candidate whose line strip / immediate input band
   touches dense dark text pixels is a glyph edge or a line drawn through
   text, not an answer blank.  Uses the rendered grayscale immediately above
   and below the physical line strip only (the wider prompt text above a
   genuine answer line remains untouched).

Both checks fail-open on missing/degenerate pixel data so they never drop a
candidate because of an uninspectable page.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

import cv2
import fitz
import numpy as np

from app.detector.config import DetectorConfig

_GRAPHIC_LINE_SOURCES = frozenset({"OPENCV", "LINEBLANK", "DOTTED", "VECTOR"})

# Candidate-level thresholds (validated on synthetic/real corpus; no fixture
# coordinates or text).  Background stats are measured on thin bands directly
# above and below the baseline, not on the whole page.
NEUTRAL_LIGHT_MIN = 0.55
NEUTRAL_PAPER_INK_MIN = 0.85
NEUTRAL_PAPER_INK_LIGHT_VALUE = 195.0
NEUTRAL_PAPER_INK_DARK_VALUE = 110.0
NEUTRAL_SATURATION_MAX = 40.0
COLORED_SATURATION_MIN = 55.0
COLORED_FRACTION_MAX = 0.02
BRIGHTNESS_MEAN_MIN = 185.0
SATURATION_MEAN_MAX = 30.0
SATURATED_FRACTION_MAX = 0.15
SATURATED_VALUE_MIN = 80
NEUTRAL_LIGHT_VALUE_MIN = 200
NEUTRAL_LIGHT_CHROMA_SPREAD_MAX = 25.0

# Glyph-contact band (pt around physical line strip).
GLYPH_BAND_PT = 4.0
GLYPH_BAND_GAP_PT = 0.5
GLYPH_MAX_DARK_DENSITY = 0.08
GLYPH_DARK_PIXEL_THRESHOLD = 180
MAX_ASSUMED_LINE_THICKNESS_PT = 4.0
# Native-word overlap: a printed line crossing a word bbox is glyph noise,
# whereas a genuine answer line sits just below/above the text bbox.
GLYPH_WORD_MIN_HORIZ_PT = 2.0
GLYPH_WORD_MIN_VERT_FRACTION = 0.25


@dataclass(frozen=True)
class PageRaster:
    """Rendered page pixel context used by the guards."""

    width_pt: float
    height_pt: float
    scale: float
    hsv: np.ndarray
    gray: np.ndarray
    # Native words in canonical bottom-left coords: (x, y, width, height).
    words: tuple[tuple[float, float, float, float], ...] = ()


@dataclass
class GuardStats:
    background_dropped: int = 0
    glyph_dropped: int = 0

    def merge(self, other: "GuardStats") -> None:
        self.background_dropped += other.background_dropped
        self.glyph_dropped += other.glyph_dropped


def _render_page_raster(page: fitz.Page, scale: float) -> PageRaster:
    pix = page.get_pixmap(
        matrix=fitz.Matrix(scale, scale),
        alpha=False,
    )
    rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
    # HSV in OpenCV convention: S/V 0..255.
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    gray = rgb.mean(axis=2).astype(np.uint8)
    page_h = float(page.rect.height)
    words: list[tuple[float, float, float, float]] = []
    try:
        for w in page.get_text("words") or []:
            try:
                x0, y0, x1, y1 = (float(w[0]), float(w[1]), float(w[2]), float(w[3]))
            except Exception:
                continue
            if x1 <= x0 or y1 <= y0:
                continue
            # fitz words are top-left origin -> canonical bottom-left.
            words.append((x0, page_h - y1, x1 - x0, y1 - y0))
    except Exception:
        words = []
    return PageRaster(
        width_pt=float(page.rect.width),
        height_pt=page_h,
        scale=float(scale),
        hsv=hsv,
        gray=gray,
        words=tuple(words),
    )


def build_page_rasters(
    pdf_bytes: bytes,
    cfg: DetectorConfig,
    page_indices: Iterable[int],
) -> dict[int, PageRaster]:
    """Render RGB/gray contexts for the requested pages (fail-open)."""
    wanted = sorted({int(p) for p in page_indices if int(p) >= 0})
    if not wanted:
        return {}
    out: dict[int, PageRaster] = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception:
        return {}
    try:
        scale = float(cfg.scale)
        for idx in wanted:
            if idx >= len(doc):
                continue
            try:
                out[idx] = _render_page_raster(doc[idx], scale)
            except Exception:
                continue
    finally:
        try:
            doc.close()
        except Exception:
            pass
    return out


def _band_slices(
    ctx: PageRaster,
    x: float,
    width: float,
    y0: float,
    y1: float,
) -> tuple[slice, slice] | None:
    """Map a canonical bottom-left band (pt) to pixel row/col slices."""
    if y1 <= y0 or width <= 0:
        return None
    scale = ctx.scale
    x0_px = max(0, int(round(x * scale)))
    x1_px = min(ctx.hsv.shape[1], int(round((x + width) * scale)))
    # Canonical y rises upward; pixel rows start at the top of the page.
    r0 = max(0, int(round((ctx.height_pt - y1) * scale)))
    r1 = min(ctx.hsv.shape[0], int(round((ctx.height_pt - y0) * scale)))
    if x1_px <= x0_px or r1 <= r0:
        return None
    return slice(r0, r1), slice(x0_px, x1_px)


def _background_band_ok(
    ctx: PageRaster,
    x: float,
    width: float,
    y0: float,
    y1: float,
) -> bool:
    slices = _band_slices(ctx, x, width, y0, y1)
    if slices is None:
        # Missing context never rejects (fail-open).
        return True
    rows, cols = slices
    hsv_roi = ctx.hsv[rows, cols]
    if hsv_roi.size == 0:
        return True
    r_roi = hsv_roi[..., 0]
    s_roi = hsv_roi[..., 1].astype(np.float32)
    v_roi = hsv_roi[..., 2].astype(np.float32)
    # Chroma spread from HSV saturation/value relationship is noisy in dark
    # pixels, so compute RGB spread directly from V/S via max-min approximation:
    # spread = V * S / 255. This keeps the check color-based and compact.
    spread = v_roi * (s_roi / 255.0)
    neutral_light = float(
        np.mean(
            (v_roi >= NEUTRAL_LIGHT_VALUE_MIN)
            & (spread <= NEUTRAL_LIGHT_CHROMA_SPREAD_MAX)
        )
    )
    # Paper + printed ink are both neutral (low saturation): paper is light,
    # ink is dark.  This tolerates dense prompt text above a genuine answer
    # line while rejecting coloured photos / midtone gradients / banners.
    neutral_paper_ink = float(
        np.mean(
            (s_roi <= NEUTRAL_SATURATION_MAX)
            & (
                (v_roi >= NEUTRAL_PAPER_INK_LIGHT_VALUE)
                | (v_roi <= NEUTRAL_PAPER_INK_DARK_VALUE)
            )
        )
    )
    colored_fraction = float(np.mean(s_roi >= COLORED_SATURATION_MIN))
    saturation_mean = float(np.mean(s_roi))
    saturated_fraction = float(np.mean(s_roi >= SATURATED_VALUE_MIN))
    brightness_mean = float(np.mean(v_roi))
    if neutral_paper_ink < NEUTRAL_PAPER_INK_MIN:
        return False
    if neutral_light < NEUTRAL_LIGHT_MIN:
        return False
    if colored_fraction > COLORED_FRACTION_MAX:
        return False
    if brightness_mean < BRIGHTNESS_MEAN_MIN:
        return False
    if saturation_mean > SATURATION_MEAN_MAX:
        return False
    if saturated_fraction > SATURATED_FRACTION_MAX:
        return False
    return True


def background_ok_rect(
    ctx: PageRaster,
    x: float,
    width: float,
    y: float,
) -> bool:
    """Paper-background gate for one line baseline (bottom-left canonical)."""
    try:
        if not (ctx.width_pt > 0 and ctx.height_pt > 0):
            return True
        if width <= 0 or not np.isfinite(width):
            return True
        if not np.isfinite(x) or not np.isfinite(y):
            return True
        # Above (= input/writing side in canonical PDF coords: y grows upward)
        # and below the physical line.  Adjacent bands only, so large photos
        # or banners fail while normal prompt text on paper remains light.
        above_ok = _background_band_ok(ctx, x, width, y + 2.0, y + 15.0)
        below_ok = _background_band_ok(ctx, x, width, y - 8.0, y - 1.0)
        return above_ok and below_ok
    except Exception:
        return True


def glyph_contact_reject_rect(
    ctx: PageRaster,
    x: float,
    width: float,
    y: float,
    thickness: float,
) -> bool:
    """True when the physical line strip / adjacent band hits glyph pixels."""
    try:
        if not (ctx.width_pt > 0 and ctx.height_pt > 0):
            return False
        if width <= 0 or not np.isfinite(width):
            return False
        if not np.isfinite(x) or not np.isfinite(y):
            return False
        try:
            line_h = float(thickness)
        except Exception:
            line_h = 1.5
        if not np.isfinite(line_h) or line_h <= 0:
            line_h = 1.5
        line_h = min(max(line_h, 1.0), MAX_ASSUMED_LINE_THICKNESS_PT)
        # 1. The physical line strip must not cross native word bboxes
        # (true for lines drawn/latched onto text rows; real answer lines sit
        # just below the text bbox with a clean gap).
        min_vert = min(line_h, max(0.25, line_h * GLYPH_WORD_MIN_VERT_FRACTION))
        for wx, wy, ww, wh in ctx.words:
            ix0 = max(x, wx)
            ix1 = min(x + width, wx + ww)
            if ix1 - ix0 < GLYPH_WORD_MIN_HORIZ_PT:
                continue
            iy0 = max(y, wy)
            iy1 = min(y + line_h, wy + wh)
            if iy1 - iy0 >= min_vert:
                return True
        above_density = _dark_density(
            ctx,
            x,
            width,
            y + line_h + GLYPH_BAND_GAP_PT,
            y + line_h + GLYPH_BAND_GAP_PT + GLYPH_BAND_PT,
        )
        below_density = _dark_density(
            ctx,
            x,
            width,
            y - GLYPH_BAND_GAP_PT - GLYPH_BAND_PT,
            y - GLYPH_BAND_GAP_PT,
        )
        return (
            above_density > GLYPH_MAX_DARK_DENSITY
            or below_density > GLYPH_MAX_DARK_DENSITY
        )
    except Exception:
        return False


def _dark_density(
    ctx: PageRaster,
    x: float,
    width: float,
    y0: float,
    y1: float,
) -> float:
    slices = _band_slices(ctx, x, width, y0, y1)
    if slices is None:
        return 0.0
    rows, cols = slices
    roi = ctx.gray[rows, cols]
    if roi.size == 0:
        return 0.0
    return float(np.mean(roi < GLYPH_DARK_PIXEL_THRESHOLD))


def _is_graphic_line_field(field: dict[str, Any]) -> bool:
    source = str(field.get("source") or "").upper()
    if source not in _GRAPHIC_LINE_SOURCES:
        return False
    ctype = str(field.get("candidateType") or field.get("type") or "").upper()
    if "CHECKBOX" in ctype or "CHECKBOX" in source:
        return False
    return True


def filter_graphic_fields(
    fields: list[dict[str, Any]],
    contexts: dict[int, PageRaster],
) -> tuple[list[dict[str, Any]], GuardStats]:
    """Drop photographic/coloured and glyph-overlapping graphic line fields."""
    stats = GuardStats()
    if not fields or not contexts:
        return fields, stats
    kept: list[dict[str, Any]] = []
    for field in fields:
        if not isinstance(field, dict) or not _is_graphic_line_field(field):
            kept.append(field)
            continue
        try:
            page_idx = int(field.get("page", -1))
        except Exception:
            kept.append(field)
            continue
        ctx = contexts.get(page_idx)
        if ctx is None:
            kept.append(field)
            continue
        rect = field.get("rect")
        if not isinstance(rect, dict):
            kept.append(field)
            continue
        try:
            x = float(rect.get("x", 0.0))
            y = float(rect.get("y", 0.0))
            width = float(rect.get("width", 0.0))
            height = float(rect.get("height", 1.5))
        except Exception:
            kept.append(field)
            continue
        if not background_ok_rect(ctx, x, width, y):
            stats.background_dropped += 1
            continue
        if glyph_contact_reject_rect(ctx, x, width, y, height):
            stats.glyph_dropped += 1
            continue
        kept.append(field)
    return kept, stats


def filter_raw_lines(
    lines: list[dict[str, Any]],
    contexts: dict[int, PageRaster],
) -> tuple[list[dict[str, Any]], GuardStats]:
    """Apply the same raster guards to missed-line suggestions (`lines[]`)."""
    stats = GuardStats()
    if not lines or not contexts:
        return lines, stats
    kept: list[dict[str, Any]] = []
    for line in lines:
        if not isinstance(line, dict):
            kept.append(line)
            continue
        source = str(line.get("source") or "").upper()
        if source not in _GRAPHIC_LINE_SOURCES:
            kept.append(line)
            continue
        try:
            page_idx = int(line.get("page", -1))
        except Exception:
            kept.append(line)
            continue
        ctx = contexts.get(page_idx)
        if ctx is None:
            kept.append(line)
            continue
        try:
            x0 = float(line.get("x0", 0.0))
            x1 = float(line.get("x1", 0.0))
            y = float(line.get("y", 0.0))
            thickness = float(line.get("thickness", 1.5) or 1.5)
        except Exception:
            kept.append(line)
            continue
        width = x1 - x0
        if not background_ok_rect(ctx, x0, width, y):
            stats.background_dropped += 1
            continue
        if glyph_contact_reject_rect(ctx, x0, width, y, thickness):
            stats.glyph_dropped += 1
            continue
        kept.append(line)
    return kept, stats
