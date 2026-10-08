"""OpenCV IMAGE candidate provider — production detector (Stage 1).

Runs the exact same raster sources as ImageDetectionEngine.detect_on_pages
historically ran per page:

    PdfBlankDetector (OPENCV/HORIZONTAL_LINE/TEXT)
    + IMAGE-only long-line recovery
    + DottedBlankDetector (DOTTED/TEXT)
    + CheckboxDetector raster (CHECKBOX/CHECKBOX)
    + IMAGE-only color-edge source (CHECKBOX/CHECKBOX)
    + IMAGE-only glyph filter + TEXT-in-CHECKBOX conflict resolution

Behavior-preserving move: the engine delegates to this provider, so output
is identical to the pre-refactor pipeline. PDF path untouched.
"""
from __future__ import annotations

import logging
from typing import Any

from app.adapters.blank_adapter import BlankFieldAdapter
from app.adapters.image_page import ImagePage
from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.checkbox_detector import CheckboxDetector
from app.detectors.image.base import ImageFieldCandidate
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_CONFIDENCE,
    _color_edge_checkbox_candidates,
    _is_image_long_answer_line,
    _is_image_small_box_fp,
    _is_text_contained_in_checkbox,
    image_effective_scale,
)
from app.detectors.image.text_field_detector import LineBlankImageFieldDetector
from app.detectors.visual.dotted_detector import DottedBlankDetector
from app.schemas.detection import PdfRect

logger = logging.getLogger(__name__)


class OpenCVImageFieldDetector:
    """Production OpenCV provider. Implements ImageFieldDetector protocol."""

    provider_id: str = "opencv"

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        self._blank = PdfBlankDetector(self.cfg)
        self._dotted = DottedBlankDetector(self.cfg)
        self._text_field = LineBlankImageFieldDetector(self.cfg)
        self._checkbox = CheckboxDetector(self.cfg)

    # ------------------------------------------------------------------
    # Protocol
    # ------------------------------------------------------------------
    def detect(self, page: ImagePage) -> list[ImageFieldCandidate]:
        """Detect candidates on one page (never raises — [] on failure)."""
        try:
            cands, _stats = self.detect_with_diagnostics(page)
            return cands
        except Exception as e:
            logger.debug("opencv provider failed page %d: %s", page.page_index, e)
            return []

    # ------------------------------------------------------------------
    # Engine entry: candidates + raw counters for diagnostics
    # ------------------------------------------------------------------
    def detect_with_diagnostics(
        self, page: ImagePage
    ) -> tuple[list[ImageFieldCandidate], dict[str, int]]:
        """Per-page detection mirroring the legacy engine body 1:1."""
        cfg = self.cfg
        gray = page.image
        pw_pt = page.page_width_pt
        ph_pt = page.page_height_pt
        page_idx = page.page_index
        # Physical px->pt scale of THIS raster (cfg.scale only describes the
        # PDF render). Checkbox gates must use it or a high-res upload reads
        # glyph loops as large boxes.
        gate_scale = image_effective_scale(page.det_width, page.det_height, cfg)

        cands: list[ImageFieldCandidate] = []
        n_opencv = 0
        n_dotted = 0
        n_lineblank = 0
        n_checkbox = 0
        n_dropped_glyph = 0
        n_dropped_in_checkbox = 0
        n_color = 0

        # Blank detector (OpenCV)
        try:
            fields_blank, raw_cands = self._blank._process_page(gray, page_idx, pw_pt, ph_pt)
            for f in fields_blank:
                cands.append(
                    PdfFieldCandidate(
                        pageIndex=f.page,
                        rect=PdfRect(x=f.rect.x, y=f.rect.y, width=f.rect.width, height=f.rect.height),
                        candidateType="HORIZONTAL_LINE",
                        sources=["OPENCV"],
                        confidence=float(f.confidence),
                        metadata={"detector": "opencv-blank"},
                    )
                )
            n_opencv += len(fields_blank)
            # IMAGE-ONLY recovery: long answer lines dropped by the shared
            # length optimum. PDF path untouched.
            recovered = 0
            for cand in (raw_cands or []):
                if not _is_image_long_answer_line(cand, cfg, pw_pt):
                    continue
                r = cand.rect
                try:
                    input_h = self._blank.calculate_input_height(float(cand.clearance_pt), True)
                except Exception:
                    input_h = float(r.height)
                cands.append(
                    PdfFieldCandidate(
                        pageIndex=page_idx,
                        rect=PdfRect(x=float(r.x), y=float(r.y), width=float(r.width), height=float(input_h)),
                        candidateType="HORIZONTAL_LINE",
                        sources=["OPENCV"],
                        confidence=IMAGE_LONG_LINE_CONFIDENCE,
                        metadata={"detector": "opencv-blank-long-line"},
                    )
                )
                recovered += 1
            n_opencv += recovered
        except Exception as e:
            logger.debug("blank detector failed page %d: %s", page_idx, e)

        # Dotted detector
        try:
            dotted_blanks = self._dotted.detect(gray, page_idx, pw_pt, ph_pt)
            for b in dotted_blanks:
                dto = BlankFieldAdapter.to_api_dto(b, ph_pt)
                # to_api_dto converts bbox (top-left) to PDF bottom-left.
                # Legacy engine dicts carried the FULL dto (id, type=DOTTED_BLANK,
                # text, length, contexts) with source=DOTTED + candidateType=DOTTED
                # defaults. Preserve extras verbatim via metadata for conversion.
                dto = dict(dto)
                dto["source"] = "DOTTED"
                dto.setdefault("type", "TEXT")
                dto.setdefault("candidateType", "DOTTED")
                r = dto.get("rect", {})
                extra = {
                    k: v
                    for k, v in dto.items()
                    if k not in ("page", "rect", "confidence", "source", "candidateType")
                }
                cands.append(
                    PdfFieldCandidate(
                        pageIndex=int(dto.get("page", page_idx)),
                        rect=PdfRect(
                            x=float(r.get("x", 0)),
                            y=float(r.get("y", 0)),
                            width=float(r.get("width", 0)),
                            height=float(r.get("height", 0)),
                        ),
                        candidateType=str(dto.get("candidateType", "DOTTED")),
                        sources=["DOTTED"],
                        confidence=float(dto.get("confidence", 0.8)),
                        metadata={"detector": "dotted", "api_extra": extra},
                    )
                )
            n_dotted += len(dotted_blanks)
        except Exception as e:
            logger.debug("dotted detector failed page %d: %s", page_idx, e)

        # Line-blank TEXT_FIELD provider (Stage 4, geometry-first). Emits
        # HORIZONTAL_LINE / TEXT candidates in the same det-pt space, so the
        # existing engine mapping, _deduplicate_fields (IoU + cross-source,
        # CHECKBOX-isolated) and grouping apply unchanged. Overlaps resolve
        # to OPENCV/DOTTED via dedup priority; this adds recall where they
        # miss (short/dashed/fragmented/low-contrast lines).
        try:
            lb_cands, lb_stats = self._text_field.detect_with_diagnostics(page)
            for c in lb_cands:
                cands.append(c)
            n_lineblank += int(lb_stats.get("LINEBLANK", 0))
        except Exception as e:
            logger.debug("lineblank detector failed page %d: %s", page_idx, e)

        # Checkbox raster (vector part is PDF-only; raster part works for images)
        try:
            cands_cb = self._checkbox._raster_page_candidates(gray, page_idx, pw_pt, ph_pt)
            kept_cb = [c for c in cands_cb if not _is_image_small_box_fp(c, cfg, gate_scale)]
            n_dropped_glyph += len(cands_cb) - len(kept_cb)
            for c in kept_cb:
                cands.append(
                    PdfFieldCandidate(
                        pageIndex=c.pageIndex,
                        rect=c.rect,
                        candidateType="CHECKBOX",
                        sources=["CHECKBOX"],
                        confidence=c.confidence,
                        metadata={**(c.metadata or {}), "detector": "checkbox-raster"},
                    )
                )
            n_checkbox += len(kept_cb)
        except Exception as e:
            logger.debug("checkbox raster failed page %d: %s", page_idx, e)

        # IMAGE-ONLY color/edge-aware source for thin/light/colored
        # hollow rectangles lost by grayscale binarization (PDF untouched).
        try:
            color_img = getattr(page, "color_det", None)
            if color_img is not None:
                cands_color = _color_edge_checkbox_candidates(
                    color_img, page_idx, pw_pt, ph_pt, cfg, gate_scale=gate_scale
                )
                kept_color = [c for c in cands_color if not _is_image_small_box_fp(c, cfg, gate_scale)]
                n_dropped_glyph += len(cands_color) - len(kept_color)
                for c in kept_color:
                    # _color_edge path already returns PdfFieldCandidate
                    cands.append(c)
                n_checkbox += len(kept_color)
                n_color += len(kept_color)
        except Exception as e:
            logger.debug("checkbox color-edge failed page %d: %s", page_idx, e)

        # IMAGE-ONLY conflict resolution: TEXT fully inside CHECKBOX
        # loses (one physical square -> CHECKBOX). PDF path untouched.
        try:
            cb_rects = [
                {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height}
                for c in cands
                if c.candidateType == "CHECKBOX"
            ]
            if cb_rects:
                before = len(cands)
                survivors: list[ImageFieldCandidate] = []
                for c in cands:
                    if c.candidateType == "CHECKBOX":
                        survivors.append(c)
                        continue
                    # Legacy parity: only OPENCV TEXT lines (type == "TEXT")
                    # lose to a containing CHECKBOX; DOTTED_BLANK and other
                    # types are always kept.
                    if c.candidateType != "HORIZONTAL_LINE":
                        survivors.append(c)
                        continue
                    r = {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height}
                    if any(_is_text_contained_in_checkbox(r, cb) for cb in cb_rects):
                        continue
                    survivors.append(c)
                n_dropped_in_checkbox += before - len(survivors)
                cands = survivors
        except Exception as e:
            logger.debug("image text/checkbox conflict pass failed page %d: %s", page_idx, e)

        stats = {
            "OPENCV": n_opencv,
            "DOTTED": n_dotted,
            "LINEBLANK": n_lineblank,
            "CHECKBOX": n_checkbox,
            "CHECKBOX_COLOR": n_color,
            "CHECKBOX_DROPPED_GLYPH": n_dropped_glyph,
            "TEXT_DROPPED_IN_CHECKBOX": n_dropped_in_checkbox,
        }
        return cands, stats


def candidate_to_engine_dict(c: ImageFieldCandidate) -> dict[str, Any]:
    """Convert a provider candidate to the legacy engine dict shape.

    Preserves the exact field contract detect.py fusion/grouping expects:
    TEXT -> {"source": OPENCV|DOTTED, "type": "TEXT"},
    CHECKBOX -> {"source": "CHECKBOX", "type": "CHECKBOX"}.
    Provider-specific API extras (dotted id/text/length/contexts) stored in
    metadata["api_extra"] are restored verbatim for byte-equivalence.
    """
    source = c.sources[0] if c.sources else "OPENCV"
    is_checkbox = c.candidateType == "CHECKBOX" or source == "CHECKBOX"
    d: dict[str, Any] = {
        "page": c.pageIndex,
        "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height},
        "confidence": c.confidence,
        "source": "CHECKBOX" if is_checkbox else source,
        "type": "CHECKBOX" if is_checkbox else "TEXT",
        "candidateType": c.candidateType,
    }
    try:
        extra = (c.metadata or {}).get("api_extra")
        if isinstance(extra, dict):
            for k, v in extra.items():
                if k not in d:
                    d[k] = v
                elif k == "type":
                    # Dotted legacy type (DOTTED_BLANK) wins over generic TEXT.
                    d[k] = v
    except Exception:
        pass
    return d
