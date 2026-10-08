"""Text-context detector — Phase 4.5.

Uses Unified Text Model (TextLayer) as single source of truth.
No direct PyMuPDF rawdict parsing; all text comes via TextWord/TextLine.
Supports both PDF_NATIVE and OCR TextPages with same logic, same coordinates.
"""
from __future__ import annotations

import math
import re
from typing import Any

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.text.types import TextLayer, TextLine, TextPage, TextWord


class TextContextDetector:
    """Detector for inline blanks via TextLayer. Implements FieldDetector."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()
        self._underscore_re = re.compile(r"(?:[_.\-−][\s]*){3,}")
        self._dot_re = re.compile(rf"\.{{{self._cfg.text_min_dot_len},}}|…+")
        self._paren_number_re = re.compile(r"\(\s*\d+\s*\)")

    # ------------------------------------------------------------------
    # New API: enrich via TextLayer
    # ------------------------------------------------------------------
    def enrich(self, page: TextPage) -> list[PdfFieldCandidate]:
        """Enrich single TextPage (PDF_NATIVE or OCR) -> candidates."""
        return self._process_text_page(page)

    def enrich_layer(self, layer: TextLayer) -> list[PdfFieldCandidate]:
        """Enrich whole TextLayer (mixed) -> candidates."""
        cands: list[PdfFieldCandidate] = []
        for page in layer.pages:
            cands.extend(self.enrich(page))
        return cands

    # ------------------------------------------------------------------
    # Backward compat: detect(pdf_bytes) -> via PdfNativeTextExtractor (native only)
    # Keeps existing tests expecting native-only behavior (scanned returns [])
    # ------------------------------------------------------------------
    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        # Use native extractor only to preserve old detect behavior (no OCR)
        try:
            from app.text.pdf_native_extractor import PdfNativeTextExtractor

            layer = PdfNativeTextExtractor().extract(pdf_bytes)
        except Exception:
            return []
        return self.enrich_layer(layer)

    # ------------------------------------------------------------------
    # Internal: TextPage -> candidates (underscore/dot + gap)
    # ------------------------------------------------------------------
    def _process_text_page(self, page: TextPage) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        cands: list[PdfFieldCandidate] = []
        # Only process if page has lines/words; empty pages return []
        if not page.lines and not page.words:
            return []
        # For gap logic, we need to know if any line contains underscore-like text
        # We'll process per line
        for line in page.lines:
            cands.extend(self._process_text_line(line, page))
        return cands

    def _process_text_line(self, line: TextLine, page: TextPage) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        words = list(line.words)
        if not words:
            return []
        # Ensure words sorted left->right (they should already be)
        words_sorted = sorted(words, key=lambda w: w.bbox.x)
        line_text = line.text  # already " ".join of word texts
        # Also build word_texts for gap metadata
        span_texts = [w.text for w in words_sorted]  # for gap text_before/after
        cands: list[PdfFieldCandidate] = []

        # STRICT GATE: an inline field requires an explicit blank marker in the
        # line (underscore/dash run "___"/"---" or dot run "..."/"…"). Lines made
        # of ordinary prose must never produce INLINE_BLANK, even when they contain
        # wide inter-word spacing or OCR holes inside letters. Both downstream
        # paths already require a marker; this makes the invariant explicit and
        # blocks future regressions.
        has_explicit_marker = bool(
            self._underscore_re.search(line_text) or self._dot_re.search(line_text)
        )
        if not has_explicit_marker:
            return cands

        # 1. Underscore / dot sequences via line.text regex, mapping to word bboxes
        # Use char mapping: line_text is " ".join, need to map match to word bboxes
        char_bboxes_for_line = self._build_char_bboxes(line, words_sorted)
        # char_bboxes_for_line is list of (char, bbox) aligned with line_text chars
        # But our line.text may differ from reconstructed via words? Use line.text directly and build mapping
        # For simplicity, use line.text as is and char_bboxes from words' chars approximation
        # Instead, run regex over line_text and map via word intervals
        for m in self._underscore_re.finditer(line_text):
            cands.extend(self._extract_from_match(m, line, page, words_sorted, line_text, char_bboxes_for_line, is_dot=False))
        for m in self._dot_re.finditer(line_text):
            start, end = m.span()
            before = line_text[max(0, start - 1):start]
            after = line_text[end:end + 1]
            if before and after and before.strip() and after.strip():
                if before[-1].isalnum() and after[0].isalnum():
                    continue
            cands.extend(self._extract_from_match(m, line, page, words_sorted, line_text, char_bboxes_for_line, is_dot=True))

        # 2. Gap-based inline blanks — only if underscore present in the line AND
        # adjacent to the gap (marker-adjacency gate below). Line-level presence
        # alone produced phantom fields over ordinary words.
        if self._underscore_re.search(line_text):
            # Use line.bbox for height reference (already canonical bottom-left)
            line_height = line.bbox.height
            if line_height <= 0:
                line_height = 10.0
            for i in range(len(words_sorted) - 1):
                wa = words_sorted[i]
                wb = words_sorted[i + 1]
                # Marker-adjacency gate: a wide inter-word space is a blank only
                # when it touches an explicit blank marker (underscore run "___"
                # or dot/dash run "..." / "---", same shapes the regex paths
                # accept). Otherwise ordinary wide spacing (tab stops,
                # right-aligned labels, justified text, multi-column merges)
                # becomes a phantom TEXT_CONTEXT field on the text row over
                # plain words. Line-level underscore presence alone is not
                # sufficient (it authorized every wide gap in the line).
                if not (
                    self._underscore_re.search(wa.text)
                    or self._underscore_re.search(wb.text)
                ):
                    continue
                padding_pt = 1.5
                gap_x0 = wa.bbox.x + wa.bbox.width + padding_pt
                gap_x1 = wb.bbox.x - padding_pt
                gap_width = gap_x1 - gap_x0
                if gap_width < cfg.text_min_gap_pt:
                    continue
                if gap_width < cfg.text_min_blank_width_pt or gap_width > cfg.text_max_blank_width_pt:
                    continue
                text_before = " ".join(span_texts[: i + 1]).strip()
                text_after = " ".join(span_texts[i + 1 :]).strip()
                if not text_before or not text_after:
                    continue
                has_paren = bool(self._paren_number_re.search(text_before[-20:] + text_after[:20]))
                # Gap rect in canonical coordinates: x = gap_x0, y = line.bbox.y (with height clamp logic)
                # Original gap y = page_height - (y_top + height) where y_top is top; for canonical line, y = line.bbox.y
                # Height clamp: if line_height>20 -> 12, y shifts accordingly (line.y + line_height -12)
                height = line_height
                y_gap = line.bbox.y
                if line_height > 20:
                    height = 12.0
                    # y shifts up by difference
                    y_gap = line.bbox.y + line_height - 12.0
                if not all(math.isfinite(v) for v in (gap_x0, y_gap, gap_width, height)):
                    continue
                if gap_width <= 0 or height <= 0:
                    continue
                # page_width for 0.8 check: use page.width
                if gap_width > page.width * 0.8:
                    continue
                try:
                    rect = PdfRect(x=round(gap_x0, 2), y=round(y_gap, 2), width=round(gap_width, 2), height=round(height, 2))
                except Exception:
                    continue
                conf = float(cfg.text_context_gap_confidence)
                if has_paren:
                    conf = min(1.0, conf + 0.05)
                cands.append(
                    PdfFieldCandidate(
                        pageIndex=page.page_index,
                        rect=rect,
                        candidateType="INLINE_BLANK",
                        sources=["TEXT_CONTEXT"],
                        confidence=conf,
                        metadata={
                            "text_before": text_before[-40:],
                            "text_after": text_after[:40],
                            "gap_width": round(gap_width, 2),
                            "line_bbox": [round(line.bbox.x, 2), round(line.bbox.y, 2), round(line.bbox.width, 2), round(line.bbox.height, 2)],
                            "has_paren_number": has_paren,
                            "font_size": None,
                        },
                    )
                )
        return cands

    def _build_char_bboxes(self, line: TextLine, words_sorted: list[TextWord]) -> list[tuple[str, list[float]]]:
        """Approximate char->bbox mapping for line.text regex.

        Since TextWord does not store per-char bboxes, we approximate by distributing word bbox evenly across chars.
        This is sufficient for underscore/dot detection which needs union of matched chars.
        Returns list aligned with line.text characters (including spaces).
        """
        # Build mapping for each character in line.text
        out: list[tuple[str, list[float]]] = []
        # We need to know word positions in line.text: " ".join(word.text)
        # Iterate words and insert space between
        for wi, w in enumerate(words_sorted):
            text = w.text
            # Estimate char width
            if len(text) == 0:
                continue
            char_w = w.bbox.width / len(text) if len(text) > 0 else w.bbox.width
            for ci, ch in enumerate(text):
                # bbox for this char: slice of word bbox
                cx0 = w.bbox.x + ci * char_w
                cx1 = cx0 + char_w
                cy0 = w.bbox.y
                cy1 = w.bbox.y + w.bbox.height
                # For canonical, y is bottom, but char bbox should be same as word's y/height
                # We'll store as [x0,y0,x1,y1] top-left? But we need consistent for underscore extraction which expects top-left then converts via utility?
                # However TextWord bbox is already canonical bottom-left, so we should store as canonical top-left converted?
                # For underscore extraction we will use canonical directly without extra conversion, so store as canonical [x0,y0,x1,y1] where y0 is bottom, y1 is top? Actually PdfRect uses x,y bottom-left, width/height, so top = y+height
                # For char union we need x0,y0,x1,y1 in canonical bottom-left expanded? Let's store as [x0, y, x1, y+height] top-left equivalent in canonical bottom-left? Simplest: store as [x0, y, x1, y+height] where y is bottom, y+height is top
                # But for union we just need min/max, so using bottom and top is fine
                # We'll store bbox as [cx0, w.bbox.y, cx1, w.bbox.y + w.bbox.height] where y is bottom, y1 is top
                out.append((ch, [cx0, cy0, cx1, cy1]))
            # Add space between words (except last)
            if wi < len(words_sorted) - 1:
                # Space char bbox: zero width gap, but for alignment we add a space with bbox between words
                # Use gap bbox: [w.bbox.x + w.bbox.width, line.bbox.y, next_word.x, line.bbox.y+height]
                # For simplicity, add space with zero bbox
                next_w = words_sorted[wi + 1]
                # space bbox is gap area
                sx0 = w.bbox.x + w.bbox.width
                sx1 = next_w.bbox.x
                # Use line's y/height for space
                sy0 = line.bbox.y
                sy1 = line.bbox.y + line.bbox.height
                out.append((" ", [sx0, sy0, sx1, sy1]))
        # Ensure length matches line.text length
        # line.text length should equal sum(len(w.text) for w in words) + (len(words)-1) spaces
        # Our out length should match that
        return out

    def _extract_from_match(self, match: re.Match, line: TextLine, page: TextPage, words_sorted: list[TextWord], line_text: str, char_bboxes: list[tuple[str, list[float]]], is_dot: bool = False) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        start, end = match.span()
        matched = char_bboxes[start:end]
        if not matched:
            return []
        xs0 = [b[0] for _, b in matched]
        ys0 = [b[1] for _, b in matched]
        xs1 = [b[2] for _, b in matched]
        ys1 = [b[3] for _, b in matched]
        if not xs0 or not ys0:
            return []
        x0 = min(xs0)
        y0 = min(ys0)
        x1 = max(xs1)
        y1 = max(ys1)
        # Горизонтальный защитный отступ внутрь поля, чтобы не задевать соседние глифы.
        # Вертикаль (y/height) не трогаем — базовая линия должна сохраняться.
        padding_pt = 1.5
        x0 = x0 + padding_pt
        x1 = x1 - padding_pt
        width = x1 - x0
        height = y1 - y0
        if height <= 0:
            height = 8.0
        if width < cfg.text_min_blank_width_pt:
            return []
        if width > cfg.text_max_blank_width_pt:
            return []
        text_before = line_text[:start].strip()[-30:]
        text_after = line_text[end:].strip()[:30]
        # For TextLayer, bboxes are already canonical bottom-left, so y = y0, height standardized to 15, x = x0, y-1 offset
        # Original used page_height - y1 -1 where y1 is bottom in top-left (top+height). For canonical, y0 is bottom, y1 is top, so y_can = y0 -1
        x_can = x0
        y_can = y0 - 1.0
        width_base = width
        height_std = 15.0
        if not all(math.isfinite(v) for v in (x_can, y_can, width_base, height_std)):
            return []
        try:
            rect = PdfRect(x=round(x_can, 2), y=round(y_can, 2), width=round(width_base, 2), height=height_std)
        except Exception:
            return []
        conf = float(cfg.text_context_underscore_confidence if not is_dot else cfg.text_context_min_confidence)
        has_paren = bool(self._paren_number_re.search(line_text[max(0, start - 20): end + 20]))
        return [
            PdfFieldCandidate(
                pageIndex=page.page_index,
                rect=rect,
                candidateType="INLINE_BLANK",
                sources=["TEXT_CONTEXT"],
                confidence=conf,
                metadata={
                    "text_before": text_before,
                    "text_after": text_after,
                    "matched_text": match.group()[:20],
                    "blank_char_count": end - start,
                    "has_paren_number": has_paren,
                    "font_size": None,
                },
            )
        ]
