"""PDF-native vector detector — Phase 2.

Analyzes page.get_drawings() for vector primitives (lines, rects) and
produces PdfFieldCandidate in canonical PDF coordinates.

This is an independent source, not a replacement for OpenCV.
For scanned PDFs it returns [].

No document-specific, page-specific or field-index logic.
All thresholds are configurable via DetectorConfig and validated on
the regression corpus.
"""
from __future__ import annotations

import math
from typing import Any

import fitz

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.text.coords import pdf_top_left_bbox_to_canonical


class PdfVectorFieldDetector:
    """Detects blank fields from PDF vector drawings.

    Implements FieldDetector. Uses PyMuPDF page.get_drawings().
    """

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        candidates, _raw_lines = self.detect_with_raw_lines(pdf_bytes)
        return candidates

    def detect_with_raw_lines(
        self, pdf_bytes: bytes
    ) -> tuple[list[PdfFieldCandidate], list[dict[str, Any]]]:
        """Return accepted candidates plus raw horizontal line geometry.

        Raw lines are reported in canonical bottom-left PDF points before any
        field filtering so callers can inspect rejected decorative lines too.
        Filtering/precision rules for candidates are unchanged.
        """
        candidates: list[PdfFieldCandidate] = []
        raw_lines: list[dict[str, Any]] = []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return candidates, raw_lines

        try:
            for page_idx in range(len(doc)):
                page = doc[page_idx]
                page_rect = page.rect
                page_width = float(page_rect.width)
                page_height = float(page_rect.height)

                # Graceful: if get_drawings fails, skip page
                try:
                    drawings = page.get_drawings()
                except Exception:
                    continue

                for d_idx, drawing in enumerate(drawings):
                    raw_line = self._drawing_to_raw_line(
                        drawing, page_idx, page_width, page_height
                    )
                    if raw_line is not None:
                        raw_lines.append(raw_line)
                    cand = self._drawing_to_candidate(
                        drawing, d_idx, page_idx, page_width, page_height
                    )
                    if cand is not None:
                        candidates.append(cand)
        finally:
            doc.close()

        return candidates, raw_lines

    def _drawing_to_raw_line(
        self,
        drawing: dict[str, Any],
        page_idx: int,
        page_width: float,
        page_height: float,
    ) -> dict[str, Any] | None:
        """Extract horizontal line-like drawing geometry without field filtering."""
        rect = drawing.get("rect")
        if rect is None:
            return None
        try:
            x0 = float(rect.x0)
            y0 = float(rect.y0)
            x1 = float(rect.x1)
            y1 = float(rect.y1)
        except Exception:
            return None
        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
            return None
        raw_width = abs(x1 - x0)
        raw_height = abs(y1 - y0)
        if raw_width <= 0 or raw_height > raw_width:
            return None
        stroke_width = drawing.get("width")
        try:
            sw = float(stroke_width) if stroke_width is not None else 0.0
        except Exception:
            sw = 0.0
        if not math.isfinite(sw) or sw <= 0:
            sw = 0.5
        thickness = raw_height if raw_height > 0 else sw
        if thickness > self._cfg.vector_max_thickness_pt:
            return None
        if raw_width < self._cfg.vector_min_length_pt:
            return None
        if not (0.0 <= x0 <= page_width + 0.5 and 0.0 <= y0 <= page_height + 0.5):
            return None
        x_left = min(x0, x1)
        y_top = min(y0, y1)
        y_canonical = page_height - (y_top + thickness)
        return {
            "page": page_idx,
            "x0": round(x_left, 2),
            "x1": round(max(x0, x1), 2),
            "y": round(y_canonical, 2),
            "thickness": round(thickness, 2),
            "source": "VECTOR",
            "classifiedAsField": False,
        }

    def _drawing_to_candidate(
        self,
        drawing: dict[str, Any],
        drawing_index: int,
        page_idx: int,
        page_width: float,
        page_height: float,
    ) -> PdfFieldCandidate | None:
        cfg = self._cfg
        rect = drawing.get("rect")
        if rect is None:
            return None

        try:
            x0 = float(rect.x0)
            y0 = float(rect.y0)
            x1 = float(rect.x1)
            y1 = float(rect.y1)
        except Exception:
            return None

        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
            return None

        raw_width = abs(x1 - x0)
        raw_height = abs(y1 - y0)

        # Handle degenerate rects where one dimension is 0 (horizontal/vertical line)
        stroke_width = drawing.get("width")
        try:
            sw = float(stroke_width) if stroke_width is not None else 0.0
        except Exception:
            sw = 0.0
        if not math.isfinite(sw) or sw <= 0:
            sw = 0.5  # default thin line thickness

        width = raw_width
        height = raw_height
        # For line primitives, rect may be degenerate (h==0 or w==0)
        # Use stroke width as thickness
        if raw_width > 0 and raw_height == 0:
            # Horizontal line
            height = sw
        elif raw_height > 0 and raw_width == 0:
            # Vertical line — not a field (Phase 2 only horizontal)
            return None
        elif raw_width == 0 and raw_height == 0:
            return None

        # Ensure width is the long side for horizontal fields
        # If drawing is vertical (height > width), skip — not a blank
        if height > width:
            # Vertical line / tall rect — not an inline blank
            return None

        if width <= 0 or height <= 0:
            return None

        # Блокировка невидимых/фоновых примитивов (фантомы Field 1,2,3 на Grammar Worksheet)
        # Прозрачные прямоугольники верстки или белые подчеркивания
        color = drawing.get("color")
        fill = drawing.get("fill")

        def _is_white(c: Any) -> bool:
            if c is None:
                return False
            try:
                # PyMuPDF может отдавать (r,g,b) в 0..1 или 0..255
                vals = list(c) if isinstance(c, (list, tuple)) else [c]
                return all((float(v) >= 0.95 if float(v) <= 1.5 else float(v) >= 250) for v in vals)
            except Exception:
                return False

        is_invisible = (not color and not fill)
        if is_invisible or (_is_white(color) and _is_white(fill)):
            return None

        # Сразу после извлечения color и fill — проверка opacity
        stroke_opacity = drawing.get("stroke_opacity", 1.0)
        fill_opacity = drawing.get("fill_opacity", 1.0)
        try:
            so = float(stroke_opacity) if stroke_opacity is not None else 1.0
            fo = float(fill_opacity) if fill_opacity is not None else 1.0
        except Exception:
            so, fo = 1.0, 1.0
        # Если примитив полностью прозрачный — это фантомный блок верстки
        if so < 0.05 and fo < 0.05:
            return None

        # Universal geometric heuristics — configurable, not document-specific
        # 1. Minimum length
        if width < cfg.vector_min_length_pt:
            return None

        # 2. Maximum thickness
        if height > cfg.vector_max_thickness_pt:
            return None

        # 3. Minimum aspect ratio (thinness)
        aspect = width / height if height > 0 else 0
        if aspect < cfg.vector_min_aspect_ratio:
            return None

        # 4. Maximum width ratio (decorative separators/tables are wide)
        if width > page_width * cfg.vector_max_width_ratio:
            return None

        # 5. Exclude full-page background fills (both dimensions large)
        # Already covered by aspect + max_width, but explicitly guard large rects
        if width >= page_width * 0.9 and height >= page_height * 0.1:
            return None

        # 6. Skip large filled rects that are not thin (e.g., page background)
        # Handled by thickness + aspect

        # Convert from top-left (PyMuPDF) to canonical bottom-left via shared utility
        x_top_left = min(x0, x1)
        y_top_left = min(y0, y1)
        try:
            base = pdf_top_left_bbox_to_canonical(x_top_left, y_top_left, x_top_left + width, y_top_left + height, page_height)
            x_canonical = base.x
            y_canonical = base.y
            # width/height from base are same as input
        except Exception:
            return None
        if not all(math.isfinite(v) for v in (x_canonical, y_canonical, width, height)):
            return None
        if width <= 0 or height <= 0:
            return None

        # Confidence: transparent, based on geometry. Phase 2 uses
        # vector_min_confidence as base; no independent probability formula.
        # Keep provenance in metadata.
        confidence = float(cfg.vector_min_confidence)
        # Slight boost for longer, thinner lines (not document-specific)
        # Keep within [0,1]
        if aspect > cfg.vector_min_aspect_ratio * 1.5:
            confidence = min(1.0, confidence + 0.05)
        if width > cfg.vector_min_length_pt * 2:
            confidence = min(1.0, confidence + 0.05)

        try:
            pdf_rect = PdfRect(
                x=round(x_canonical, 2),
                y=round(y_canonical, 2),
                width=round(width, 2),
                height=round(height, 2),
            )
        except Exception:
            return None

        primitive = drawing.get("type", "unknown")
        return PdfFieldCandidate(
            pageIndex=page_idx,
            rect=pdf_rect,
            candidateType="VECTOR_LINE",
            sources=["VECTOR"],
            confidence=confidence,
            metadata={
                "primitive": primitive,
                "stroke_width": sw,
                "length": round(width, 2),
                "thickness": round(height, 2),
                "aspect_ratio": round(aspect, 2),
                "drawing_index": drawing_index,
                "page_width": page_width,
                "page_height": page_height,
                "raw_rect": [round(x0, 2), round(y0, 2), round(float(rect.x1), 2), round(float(rect.y1), 2)],
            },
        )
