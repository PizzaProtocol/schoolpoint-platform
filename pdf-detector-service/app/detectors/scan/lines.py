"""Scan-tuned raster line detection — faint/low-contrast answer blanks.

The shared ``LineBlankImageFieldDetector`` is tuned for clean renders
(``min_line_length_pt=30``, solid coverage >= 0.40, confidence >= 0.50).
On real scans (weak contrast, tinted background, thin/faded rules such as
``Advice: _____``) faint underlines fall below those gates and no
``LINEBLANK``/``TEXT`` field is produced at all.

This module is a small, scan-only recall path with explicitly lowered
sensitivity. It applies the required horizontal morphology itself —
``cv2.adaptiveThreshold`` followed by a horizontally-elongated
``cv2.getStructuringElement`` kernel — then validates thin horizontal
structures and maps them from image pixels back to canonical PDF points
(bottom-left origin) via the plain ``dpi/72`` render scale, so results
flow unchanged through ``CandidateFusion``/dedup/grouping.

No new config, no ML/OCR, no module state.
"""
from __future__ import annotations

import cv2
import numpy as np

from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect

# Lenient scan gates (deliberately below the shared IMAGE detector so
# faded/thin scan rules survive; geometry still rejects glyph noise).
SCAN_LINE_MIN_LENGTH_PT = 20.0
SCAN_LINE_MIN_ASPECT = 8.0
SCAN_LINE_MAX_THICKNESS_PT = 5.0
SCAN_LINE_SOLID_MIN_COVERAGE = 0.25
SCAN_LINE_MIN_CONFIDENCE = 0.35
SCAN_LINE_MAX_WIDTH_RATIO = 0.95
# Table-grid suppression (mirrors the shared detector): vertical-mask
# energy through the candidate interior means a grid intersection
# (T-junction), not an answer blank. Grids span the page and would
# otherwise pass the lenient gates.
SCAN_LINE_MAX_VERTICAL_OVERLAP = 0.15
SCAN_LINE_ENDPOINT_ZONE_RATIO = 0.12


def _normalize_block_size(value: int) -> int:
    block_size = int(value)
    if block_size % 2 == 0:
        block_size += 1
    return max(3, block_size)


def detect_scan_lines(
    gray: np.ndarray,
    page_idx: int,
    page_w_pt: float,
    page_h_pt: float,
    scale: float,
    adaptive_block_size: int = 15,
    adaptive_c: int = 8,
) -> list[PdfFieldCandidate]:
    """Detect faint horizontal answer lines on one scan render.

    Args:
        gray: Enhanced scan grayscale (uint8, shape (h, w)).
        page_idx: Zero-based page index.
        page_w_pt / page_h_pt: Page size in canonical PDF points.
        scale: px-per-pt render scale (``cfg.scale`` = dpi/72).
        adaptive_block_size / adaptive_c: Binarization params (cfg reuse).

    Returns:
        ``PdfFieldCandidate`` list (``HORIZONTAL_LINE``/``LINEBLANK``) in
        canonical PDF points. Never raises; empty list on any failure.
    """
    try:
        if gray is None or getattr(gray, "size", 0) == 0 or scale <= 0:
            return []
        if getattr(gray, "ndim", 2) != 2:
            return []
        img_h, img_w = gray.shape[:2]
        if img_h <= 0 or img_w <= 0:
            return []

        # 1. Adaptive binarization (lines white on black).
        try:
            binary = cv2.adaptiveThreshold(
                gray,
                255,
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY_INV,
                _normalize_block_size(adaptive_block_size),
                int(adaptive_c),
            )
        except Exception:
            return []

        # 2. Horizontal morphology: fuse micro-gaps, then open with a
        # horizontally-elongated structuring element to keep only long
        # horizontal structures. A vertical mask is built in parallel for
        # table-grid suppression (grid intersections are not blanks).
        try:
            fuse_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 1))
            fused = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, fuse_kernel)
            h_len_px = max(1, int(round(SCAN_LINE_MIN_LENGTH_PT * scale)))
            h_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (h_len_px, 1))
            horizontal = cv2.morphologyEx(fused, cv2.MORPH_OPEN, h_kernel)
            v_len_px = max(1, int(round(18.0 * scale)))
            v_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, v_len_px))
            vertical_mask = cv2.morphologyEx(binary, cv2.MORPH_OPEN, v_kernel)
        except Exception:
            return []

        try:
            contours, _ = cv2.findContours(
                horizontal, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
            )
        except Exception:
            return []
        if not contours:
            return []

        min_len_px = SCAN_LINE_MIN_LENGTH_PT * scale
        max_w_px = page_w_pt * SCAN_LINE_MAX_WIDTH_RATIO * scale
        # Margin bands (mirrors the shared detector): rules touching the
        # page edge are structural borders/grid lines, not answer blanks.
        margin_x_px = page_w_pt * 0.04 * scale
        margin_y_px = page_h_pt * 0.04 * scale
        out: list[PdfFieldCandidate] = []
        for cnt in contours or []:
            try:
                x, y, w, h = cv2.boundingRect(cnt)
            except Exception:
                continue
            if w < min_len_px or w > max_w_px:
                continue
            if (
                x < margin_x_px
                or (x + w) > (img_w - margin_x_px)
                or y < margin_y_px
                or (y + h) > (img_h - margin_y_px)
            ):
                continue
            if h <= 0 or (w / max(1, h)) < SCAN_LINE_MIN_ASPECT:
                continue
            w_pt = w / scale
            h_pt = h / scale
            if h_pt > SCAN_LINE_MAX_THICKNESS_PT:
                continue
            # Table-grid suppression: vertical energy through the interior
            # (endpoint zones excluded) means a grid/T-junction, not a blank.
            try:
                ih, iw = vertical_mask.shape[:2]
                vx0, vx1 = max(0, x), min(iw, x + w)
                vy0, vy1 = max(0, y), min(ih, y + h)
                if vx1 > vx0 and vy1 > vy0:
                    roi_v = vertical_mask[vy0:vy1, vx0:vx1]
                    zx = int(round(w * SCAN_LINE_ENDPOINT_ZONE_RATIO))
                    interior = roi_v if zx * 2 >= roi_v.shape[1] else roi_v[:, zx : roi_v.shape[1] - zx]
                    col_energy = np.count_nonzero(interior, axis=0) > 0
                    overlap = float(np.count_nonzero(col_energy)) / float(max(1, interior.shape[1]))
                    if overlap > SCAN_LINE_MAX_VERTICAL_OVERLAP:
                        continue
            except Exception:
                pass
            # Ink continuity along the centre row (lenient: faint but
            # coherent strokes pass; JPEG smear/noise does not).
            try:
                y0 = max(0, y)
                y1 = min(binary.shape[0], y + h)
                x0 = max(0, x)
                x1 = min(binary.shape[1], x + w)
                if y1 <= y0 or x1 <= x0:
                    continue
                roi = binary[y0:y1, x0:x1]
                if roi.size == 0:
                    continue
                mid = roi[roi.shape[0] // 2, :]
                coverage = float(np.count_nonzero(mid)) / float(max(1, roi.shape[1]))
            except Exception:
                continue
            if coverage < SCAN_LINE_SOLID_MIN_COVERAGE:
                continue
            # Confidence: length + continuity, floored at the lenient gate.
            try:
                rel_len = w_pt / max(1.0, page_w_pt)
                s_len = max(0.0, min(1.0, rel_len / 0.30))
                conf = 0.45 * s_len + 0.55 * max(0.0, min(1.0, coverage))
                conf = max(SCAN_LINE_MIN_CONFIDENCE, min(1.0, conf))
            except Exception:
                conf = SCAN_LINE_MIN_CONFIDENCE
            if conf < SCAN_LINE_MIN_CONFIDENCE:
                continue
            # Pixel -> canonical PDF points (bottom-left origin).
            try:
                x_pt = x / scale
                y_pt = page_h_pt - ((y + h) / scale)
                rect = PdfRect(
                    x=round(x_pt, 2),
                    y=round(y_pt, 2),
                    width=round(w_pt, 2),
                    height=round(h_pt, 2),
                )
            except Exception:
                continue
            out.append(
                PdfFieldCandidate(
                    pageIndex=page_idx,
                    rect=rect,
                    candidateType="HORIZONTAL_LINE",
                    sources=["LINEBLANK"],
                    confidence=float(round(conf, 3)),
                    metadata={
                        "detector": "scan-line",
                        "line_profile": "SOLID",
                        "coverage": round(float(coverage), 3),
                    },
                )
            )

        if len(out) > 1:
            ordered = sorted(out, key=lambda c: (-c.confidence, c.rect.x, c.rect.y))
            kept: list[PdfFieldCandidate] = []
            for cand in ordered:
                ra = (cand.rect.x, cand.rect.y, cand.rect.width, cand.rect.height)
                drop = False
                for ex in kept:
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
            out = sorted(kept, key=lambda c: (c.rect.x, c.rect.y))
        return out
    except Exception:
        return []
