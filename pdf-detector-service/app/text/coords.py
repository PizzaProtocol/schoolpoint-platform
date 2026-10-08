"""Coordinate utilities — Phase 4.2 single source of truth.

PDF native rawdict: [x0,y0,x1,y1] top-left pt
Canonical PDF: PdfRect(x=x0, y=page_height - y1, w=x1-x0, h=y1-y0) bottom-left pt
Image: PdfRect(x=x0, y=y0, w=x1-x0, h=y1-y0) top-left px

No duplication across TextContext/OCR/TextNormalizer.
"""
from __future__ import annotations

import math

from app.schemas.detection import PdfRect


def pdf_top_left_bbox_to_canonical(
    x0: float, y0: float, x1: float, y1: float, page_height: float
) -> PdfRect:
    """Convert PyMuPDF top-left bbox to canonical bottom-left PdfRect.

    Args:
        x0, y0, x1, y1: bbox in top-left pt (PyMuPDF)
        page_height: page height in pt

    Returns:
        PdfRect in PDF_POINTS_BOTTOM_LEFT.
    """
    for v in (x0, y0, x1, y1, page_height):
        if not math.isfinite(v):
            raise ValueError("coords must be finite")
    # Allow swapped? Normalize to x0<=x1 etc but callers should already validated
    if x0 > x1:
        x0, x1 = x1, x0
    if y0 > y1:
        y0, y1 = y1, y0
    w = x1 - x0
    h = y1 - y0
    if w <= 0 or h <= 0:
        raise ValueError("bbox must have positive size")
    if page_height <= 0 or not math.isfinite(page_height):
        raise ValueError("page_height must be positive finite")
    x = x0
    y = page_height - y1
    return PdfRect(x=x, y=y, width=w, height=h)


def image_bbox_to_rect(x0: float, y0: float, x1: float, y1: float) -> PdfRect:
    """Image pixels top-left bbox -> PdfRect (still top-left px, stored in PdfRect)."""
    for v in (x0, y0, x1, y1):
        if not math.isfinite(v):
            raise ValueError("coords must be finite")
    if x0 > x1:
        x0, x1 = x1, x0
    if y0 > y1:
        y0, y1 = y1, y0
    w = x1 - x0
    h = y1 - y0
    if w <= 0 or h <= 0:
        raise ValueError("bbox must have positive size")
    return PdfRect(x=x0, y=y0, width=w, height=h)


# Explicit clamp helper (separate from validation per spec §18)
def clamp_to_page(rect: PdfRect, page_width: float, page_height: float) -> PdfRect:
    """Clamp rect to page bounds (use only when overshoot is due to OCR rounding)."""
    x = max(0.0, min(rect.x, page_width))
    y = max(0.0, min(rect.y, page_height))
    w = max(0.0, min(rect.width, page_width - x))
    h = max(0.0, min(rect.height, page_height - y))
    if w <= 0 or h <= 0:
        raise ValueError("clamped rect has non-positive size")
    return PdfRect(x=x, y=y, width=w, height=h)
