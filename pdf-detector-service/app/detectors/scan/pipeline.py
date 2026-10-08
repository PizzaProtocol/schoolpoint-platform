"""Scan-aware PDF pipeline — per-page composition of IMAGE raster detectors.

For every page of a PDF it classifies the page as DIGITAL / RASTER / MIXED.
Only RASTER and MIXED pages enter the scan path:

1. shape-preserving enhancement (CLAHE only, never geometry); candidate
   rects stay in canonical PDF points via ``dpi/72`` (no inverse mapping);
2. ``LineBlankImageFieldDetector`` on the enhanced render → TEXT blanks
   (solid / dashed / fragmented) with ``source="LINEBLANK"``;
3. shared grayscale checkbox raster path on the enhanced render → recovery
   of faint-border checkboxes (existing raw-render boxes are kept by dedup);
4. TEXT-in-CHECKBOX conflict resolution (checked before the engine-level
   dedup, which cannot see CHECKBOX vs TEXT overlaps);
5. OCR-as-context bounded confidence boost (never removes / creates).

Coordinates are canonical PDF points (bottom-left origin), same as every
other PDF detector in ``DetectorService``. This layer only composes existing
detectors — no copied internals, no new ML/OCR engine, no module state.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

import fitz
import numpy as np

from app.adapters.image_page import ImagePage
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.checkbox_detector import CheckboxDetector
from app.detectors.image.rules import _is_text_contained_in_checkbox
from app.detectors.image.text_field_detector import LineBlankImageFieldDetector
from app.detectors.scan.classification import (
    PageClassifier,
    PageKind,
    PageSignals,
)
from app.detectors.scan.checkbox import (
    filter_scan_checkbox_candidates,
    text_words_for_page,
)
from app.detectors.scan.lines import detect_scan_lines
from app.detectors.scan.ocr_context import (
    enrich_with_ocr_context,
    ocr_words_for_page,
)
from app.detectors.scan.preprocessing import prepare_scan_page
from app.services.pdf_renderer import (
    render_page_to_grayscale,
    render_pdf_pages_to_grayscale,
)
from app.text.document_text_service import DocumentTextService
from app.text.types import TextLayer, TextSource


def _ink_coverage(gray: np.ndarray) -> float:
    """Fraction of dark (<200) pixels on the raw rendered page."""
    try:
        if gray is None or gray.size == 0:
            return 0.0
        return float(np.mean(gray < 200))
    except Exception:
        return 0.0


def _fitz_signals(fitz_page: fitz.Page) -> tuple[int, float, int]:
    """(image_blocks, image_coverage_ratio, drawing_items) via PyMuPDF."""
    image_blocks = 0
    img_area = 0.0
    try:
        for info in fitz_page.get_image_info():
            bbox = info.get("bbox")
            if not bbox or len(bbox) != 4:
                continue
            x0, y0, x1, y1 = (float(v) for v in bbox)
            image_blocks += 1
            img_area += max(0.0, x1 - x0) * max(0.0, y1 - y0)
    except Exception:
        pass
    page_area = 0.0
    try:
        page_area = float(fitz_page.rect.width * fitz_page.rect.height)
    except Exception:
        pass
    coverage = min(1.0, img_area / page_area) if page_area > 0 else 0.0
    drawings = 0
    try:
        drawings = int(len(fitz_page.get_drawings()))
    except Exception:
        drawings = 0
    return image_blocks, coverage, drawings


def _text_signals(text_layer: TextLayer | None, page_index: int) -> tuple[int, int, int]:
    """(native_words, native_chars, ocr_words) for one page from TextLayer."""
    if text_layer is None:
        return 0, 0, 0
    for page in text_layer.pages:
        if page.page_index != page_index:
            continue
        if page.source == TextSource.OCR:
            return 0, 0, len(page.words)
        native_words = len(page.words)
        native_chars = sum(len(w.text.strip()) for w in page.words if w.text.strip())
        return native_words, native_chars, 0
    return 0, 0, 0


def _to_rect(c: PdfFieldCandidate) -> dict[str, float]:
    return {
        "x": float(c.rect.x),
        "y": float(c.rect.y),
        "width": float(c.rect.width),
        "height": float(c.rect.height),
    }


def _lineblank_dict(c: PdfFieldCandidate) -> dict[str, Any]:
    return {
        "page": c.pageIndex,
        "rect": _to_rect(c),
        "confidence": float(c.confidence),
        "source": "LINEBLANK",
        "type": "TEXT",
        "candidateType": "HORIZONTAL_LINE",
    }


def _checkbox_dict(c: PdfFieldCandidate) -> dict[str, Any]:
    return {
        "page": c.pageIndex,
        "rect": _to_rect(c),
        "confidence": float(c.confidence),
        "source": "CHECKBOX",
        "type": "CHECKBOX",
        "candidateType": "CHECKBOX",
    }


@dataclass(frozen=True)
class ScanAwareResult:
    """Output of the scan-aware pipeline for one request (no module state)."""

    lineblank_dicts: list[dict[str, Any]] = field(default_factory=list)
    checkbox_dicts: list[dict[str, Any]] = field(default_factory=list)
    diagnostics: dict[str, Any] = field(default_factory=dict)

    @property
    def fields(self) -> list[dict[str, Any]]:
        return self.lineblank_dicts + self.checkbox_dicts


class ScanAwarePdfDetector:
    """Composes existing IMAGE raster detectors for RASTER/MIXED PDF pages."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        self._lineblank = LineBlankImageFieldDetector(self.cfg)
        self._checkbox = CheckboxDetector(self.cfg)
        self._classifier = PageClassifier()

    def detect(
        self,
        pdf_bytes: bytes,
        text_layer: TextLayer | None = None,
    ) -> ScanAwareResult:
        """Detect scan-aware TEXT/CHECKBOX fields per page.

        Args:
            pdf_bytes: Raw PDF file content.
            text_layer: Optional already-extracted ``TextLayer``. When None,
                it is built once via ``DocumentTextService`` (which OCRs only
                pages without meaningful native text). Callers in
                ``DetectorService`` pass the shared layer to avoid double OCR.

        Returns:
            ``ScanAwareResult`` with LINEBLANK/CHECKBOX field dicts in
            canonical PDF points and diagnostics. Never raises.
        """
        t0 = time.monotonic()
        if text_layer is None:
            try:
                text_layer = DocumentTextService().extract_pdf(pdf_bytes)
            except Exception:
                text_layer = None

        classification: dict[int, str] = {}
        preprocessed_pages: list[int] = []
        lineblank_dicts: list[dict[str, Any]] = []
        checkbox_dicts: list[dict[str, Any]] = []
        solid = 0
        dashed = 0
        boosted_total = 0
        diagnostics_acc: dict[str, int] = {}

        fitz_sigs: dict[int, tuple[int, float, int]] = {}
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            fitz_sigs = {i: _fitz_signals(doc[i]) for i in range(len(doc))}
            doc.close()
        except Exception:
            fitz_sigs = {}

        # RASTER/MIXED both require embedded-image evidence (image_blocks > 0).
        # Pages without any image can never be a scan -> classify DIGITAL
        # without rendering them (keeps digital documents inside existing
        # performance bounds: no scan preprocessing on non-scan pages).
        page_items: list[tuple[int, np.ndarray, float, float]] = []
        if fitz_sigs:
            render_indices = [i for i, (blocks, _c, _d) in fitz_sigs.items() if blocks > 0]
            for page_idx in render_indices:
                try:
                    gray, pw, ph = render_page_to_grayscale(pdf_bytes, page_idx, self.cfg.dpi)
                    page_items.append((page_idx, gray, pw, ph))
                except Exception:
                    continue
        else:
            try:
                page_items = [
                    (i, gray, pw, ph)
                    for i, (gray, pw, ph) in enumerate(
                        render_pdf_pages_to_grayscale(pdf_bytes, self.cfg.dpi)
                    )
                ]
            except Exception:
                page_items = []

        for page_idx, gray, pw, ph in page_items:
            image_blocks, coverage, drawings = fitz_sigs.get(page_idx, (0, 0.0, 0))
            nw, nc, ow = _text_signals(text_layer, page_idx)
            signals = PageSignals(
                page_index=page_idx,
                native_words=nw,
                native_chars=nc,
                image_blocks=image_blocks,
                image_coverage_ratio=coverage,
                drawing_items=drawings,
                ink_coverage=_ink_coverage(gray),
                ocr_words=ow,
            )
            kind = self._classifier.classify(signals)
            classification[page_idx] = kind.value
            if kind not in (PageKind.RASTER, PageKind.MIXED):
                continue

            prep = prepare_scan_page(gray)
            if prep.illumination_applied:
                preprocessed_pages.append(page_idx)

            enhanced = prep.enhanced
            det_h, det_w = enhanced.shape[:2]
            scan_page = ImagePage(
                image=enhanced,
                orig_width=det_w,
                orig_height=det_h,
                det_width=det_w,
                det_height=det_h,
                page_index=page_idx,
                source_type="PDF",
                was_resized=False,
                scale_x=1.0,
                scale_y=1.0,
                detector_scale=self.cfg.scale,
                page_width_pt=pw,
                page_height_pt=ph,
                metadata={
                    "scan_page_processed": True,
                    "page_kind": kind.value,
                    "preprocess_steps": list(prep.steps),
                },
            )

            try:
                line_cands, line_stats = self._lineblank.detect_with_diagnostics(scan_page)
            except Exception:
                line_cands, line_stats = [], {}
            solid += int(line_stats.get("LINEBLANK_SOLID", 0))
            dashed += int(line_stats.get("LINEBLANK_DASHED", 0))

            # Scan-tuned recall path for faint/low-contrast rules
            # (Advice: _____): explicit adaptiveThreshold + horizontal
            # morphology with lowered gates. Merged at candidate level so
            # the shared detector keeps priority via confidence ordering.
            try:
                scan_lines = detect_scan_lines(
                    enhanced,
                    page_idx,
                    pw,
                    ph,
                    self.cfg.scale,
                    self.cfg.adaptive_block_size,
                    self.cfg.adaptive_c,
                )
            except Exception:
                scan_lines = []
            if scan_lines:
                try:
                    seen = [
                        (
                            round(float(c.rect.x), 2),
                            round(float(c.rect.y), 2),
                            round(float(c.rect.width), 2),
                            round(float(c.rect.height), 2),
                        )
                        for c in line_cands
                    ]
                    for extra in scan_lines:
                        key = (
                            round(float(extra.rect.x), 2),
                            round(float(extra.rect.y), 2),
                            round(float(extra.rect.width), 2),
                            round(float(extra.rect.height), 2),
                        )
                        if key not in seen:
                            line_cands.append(extra)
                            seen.append(key)
                    solid += len(scan_lines)
                except Exception:
                    pass

            try:
                cb_cands = self._checkbox._raster_page_candidates(  # noqa: SLF001 - sanctioned composition boundary
                    enhanced, page_idx, pw, ph
                )
            except Exception:
                cb_cands = []

            # Scan-layer hard guards: glyph cavities inside letters (e.g. the
            # hole of "o" in "traveling to") survive the shared raster path
            # on CLAHE-enhanced renders as micro-CHECKBOX boxes. Drop them
            # here by source-pixel size, tight square aspect and
            # TextLayer intersection before they reach dedup/grouping.
            try:
                guard_words = text_words_for_page(text_layer, page_idx)
            except Exception:
                guard_words = []
            try:
                cb_cands, cb_guard_stats = filter_scan_checkbox_candidates(
                    cb_cands, guard_words, self.cfg.scale
                )
            except Exception:
                cb_guard_stats = {}
            for _k, _v in (cb_guard_stats or {}).items():
                try:
                    diagnostics_acc[_k] = int(diagnostics_acc.get(_k, 0)) + int(_v)
                except Exception:
                    continue

            cb_rects = [_to_rect(c) for c in cb_cands]
            keep_lines: list[PdfFieldCandidate] = []
            for c in line_cands:
                if any(
                    _is_text_contained_in_checkbox(_to_rect(c), cbr)
                    for cbr in cb_rects
                ):
                    continue
                keep_lines.append(c)

            words = ocr_words_for_page(text_layer, page_idx)
            if words:
                try:
                    keep_lines, boosted = enrich_with_ocr_context(keep_lines, words)
                    boosted_total += boosted
                except Exception:
                    keep_lines = list(keep_lines)

            for c in keep_lines:
                lineblank_dicts.append(_lineblank_dict(c))
            for c in cb_cands:
                checkbox_dicts.append(_checkbox_dict(c))

        # Pages without embedded images were never rendered -> DIGITAL.
        for idx, (blocks, _cov, _draw) in fitz_sigs.items():
            if idx not in classification:
                classification[idx] = PageKind.DIGITAL.value

        diagnostics = {
            "scan_enabled": True,
            "page_classification": classification,
            "scan_text": len(lineblank_dicts),
            "scan_checkbox": len(checkbox_dicts),
            "scan_line_solid": solid,
            "scan_line_dashed": dashed,
            "scan_preprocessed_pages": preprocessed_pages,
            "scan_ocr_enriched": boosted_total,
            "scan_time_ms": round((time.monotonic() - t0) * 1000, 2),
            **diagnostics_acc,
        }
        return ScanAwareResult(
            lineblank_dicts=lineblank_dicts,
            checkbox_dicts=checkbox_dicts,
            diagnostics=diagnostics,
        )