"""OCR field detector — Phase 5.

Independent detector for raster-only pages where native text layer is
sparse. Uses an interchangeable OCR engine to obtain text/layout,
then applies universal inline-blank heuristics (underscore, gaps) in
canonical PDF coordinates.

No document-specific logic, language-agnostic, configurable via
DetectorConfig. For scanned PDFs it returns candidates; for digital
PDFs with sufficient native text it gracefully returns [] when
ocr_use_heuristic is True (fast path).
"""
from __future__ import annotations

import math
import re
from typing import Any, Callable, TypedDict

import fitz
import numpy as np

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect
from app.text.coords import pdf_top_left_bbox_to_canonical
from app.text.ocr_engine import OcrEngine, OcrWord, StubOcrEngine, get_ocr_engine

# Backward compat re-exports (existing tests import from here)
__all__ = ["OcrWord", "OcrEngine", "StubOcrEngine", "_default_ocr_engine"]


def _default_ocr_engine() -> OcrEngine:
    """Legacy factory — now delegates to text layer factory.

    Kept for backward compat; new code should use app.text.ocr_engine.get_ocr_engine.
    """
    return get_ocr_engine()


class OcrFieldDetector:
    """Universal OCR detector for inline blanks on raster pages.

    Implements FieldDetector. Adaptive heuristic decides if OCR is worth
    running (native text sparse + image-only page). Language is
    configurable, no hard-coded English dictionaries.
    """

    def __init__(
        self,
        cfg: DetectorConfig | None = None,
        ocr_engine: OcrEngine | None = None,
        ocr_engine_factory: Callable[[], OcrEngine] | None = None,
    ) -> None:
        self._cfg = cfg or DetectorConfig()
        if ocr_engine is not None:
            self._engine = ocr_engine
        elif ocr_engine_factory is not None:
            self._engine = ocr_engine_factory()
        else:
            self._engine = _default_ocr_engine()
        # Patterns — same as TextContextDetector but configurable
        self._underscore_re = re.compile(rf"_{{{self._cfg.text_min_underscore_len},}}")
        self._dot_re = re.compile(rf"\.{{{self._cfg.text_min_dot_len},}}|…+")
        self._paren_re = re.compile(r"\(\s*\d+\s*\)")

    def _is_scanned_page(self, page: fitz.Page, rawdict: Any) -> bool:
        # Heuristic: native text sparse and has image
        total_chars = 0
        if isinstance(rawdict, dict):
            blocks_any = rawdict.get("blocks", [])
            blocks = blocks_any if isinstance(blocks_any, list) else []
            for block in blocks:
                if not isinstance(block, dict) or block.get("type") != 0:
                    continue
                for line in block.get("lines", []) or []:
                    if not isinstance(line, dict):
                        continue
                    for span in line.get("spans", []) or []:
                        if not isinstance(span, dict):
                            continue
                        txt = span.get("text", "") or "".join(
                            ch.get("c", "") for ch in span.get("chars", []) if isinstance(ch, dict)
                        )
                        total_chars += len(txt)
        has_image = len(page.get_images(full=True)) > 0
        # Scanned if text is sparse and has image, or text is very short
        if total_chars < self._cfg.ocr_min_text_length and has_image:
            return True
        if total_chars < 5:
            return has_image
        return False

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        if not self._cfg.ocr_enabled:
            return []

        cands: list[PdfFieldCandidate] = []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return []

        try:
            for page_idx in range(len(doc)):
                page = doc[page_idx]
                page_width = float(page.rect.width)
                page_height = float(page.rect.height)

                # Get native rawdict to decide if OCR is needed
                try:
                    rawdict = page.get_text("rawdict")
                except Exception:
                    rawdict = {}

                is_scanned = self._is_scanned_page(page, rawdict) if self._cfg.ocr_use_heuristic else True
                if self._cfg.ocr_use_heuristic and not is_scanned:
                    # Digital page with sufficient native text — skip OCR for performance
                    continue

                # Render page to image for OCR
                scale = self._cfg.scale  # dpi/72
                # Use pixmap rendering
                try:
                    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                    # Convert to numpy
                    if pix.n == 3:
                        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
                    elif pix.n == 4:
                        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 4)[:, :, :3]
                    else:
                        continue
                    # Convert RGB to BGR for OCR engines that expect BGR
                    # RapidOCR/EasyOCR handle RGB, so keep as is
                except Exception:
                    continue

                # Run OCR
                try:
                    ocr_words = self._engine.recognize(img, self._cfg.ocr_language)
                except Exception:
                    continue

                if not ocr_words:
                    continue

                # Group OCR words into lines by y overlap, then find blanks
                # OCR words have bbox in image pixels (top-left)
                # Convert to PDF points: pdf_x = img_x / scale, pdf_y = page_height - (img_y + h)/scale
                # First, sort words into lines
                # Use y center clustering: words with y centers within 5pt are same line
                y_tolerance = 5 * scale  # 5pt in image pixels
                lines: list[list[dict[str, Any]]] = []  # type: ignore[misc]
                # Sort by y then x
                sorted_words = sorted(ocr_words, key=lambda w: (w["bbox"][1], w["bbox"][0]))  # type: ignore[operator]
                for w in sorted_words:
                    bbox = w["bbox"]
                    if len(bbox) != 4:
                        continue
                    x0, y0, x1, y1 = bbox
                    if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                        continue
                    # Check if word is on current line (y overlap)
                    placed = False
                    for line in lines:
                        # Compare y center
                        line_ys = [(word["bbox"][1] + word["bbox"][3]) / 2 for word in line]
                        avg_y = sum(line_ys) / len(line_ys)
                        cur_y = (y0 + y1) / 2
                        if abs(cur_y - avg_y) < y_tolerance:
                            line.append(w)  # type: ignore[arg-type]
                            placed = True
                            break
                    if not placed:
                        lines.append([w])  # type: ignore[list-item]

                for line_words in lines:
                    if len(line_words) < 1:
                        continue
                    # Sort line words by x
                    line_words_sorted = sorted(line_words, key=lambda w: w["bbox"][0])
                    # Build line text
                    line_text = " ".join(w["text"] for w in line_words_sorted)

                    # 1. Underscore / dot sequences in OCR text
                    for m in self._underscore_re.finditer(line_text):
                        # Find corresponding bbox by mapping char positions to words
                        # For simplicity, use line bbox
                        cand = self._words_to_candidate(
                            line_words_sorted, m, line_text, page_idx, page_width, page_height, scale, is_dot=False
                        )
                        if cand:
                            cands.append(cand)
                    for m in self._dot_re.finditer(line_text):
                        # Filter version numbers
                        start, end = m.span()
                        before = line_text[max(0, start - 1) : start]
                        after = line_text[end : end + 1]
                        if before and after and before.strip() and after.strip():
                            if before[-1].isalnum() and after[0].isalnum():
                                continue
                        cand = self._words_to_candidate(
                            line_words_sorted, m, line_text, page_idx, page_width, page_height, scale, is_dot=True
                        )
                        if cand:
                            cands.append(cand)

                    # 2. Gap-based blanks (large whitespace between words on same line)
                    for i in range(len(line_words_sorted) - 1):
                        w_a = line_words_sorted[i]
                        w_b = line_words_sorted[i + 1]
                        gap_x0 = float(w_a["bbox"][2])
                        gap_x1 = float(w_b["bbox"][0])
                        gap_width_img = gap_x1 - gap_x0
                        gap_width_pt = gap_width_img / scale
                        if gap_width_pt < self._cfg.text_min_gap_pt:
                            continue
                        if gap_width_pt < self._cfg.text_min_blank_width_pt or gap_width_pt > self._cfg.text_max_blank_width_pt:
                            continue
                        # Check text context
                        text_before = " ".join(w["text"] for w in line_words_sorted[: i + 1]).strip()
                        text_after = " ".join(w["text"] for w in line_words_sorted[i + 1 :]).strip()
                        if not text_before or not text_after:
                            continue
                        has_paren = bool(self._paren_re.search(text_before[-20:] + text_after[:20]))
                        # Use gap position
                        # y is line's y (average)
                        ys = [w["bbox"][1] for w in line_words_sorted]
                        ye = [w["bbox"][3] for w in line_words_sorted]
                        y_top_img = min(ys)
                        y_bottom_img = max(ye)
                        h_img = y_bottom_img - y_top_img
                        if h_img <= 0:
                            h_img = 10 * scale
                        # Convert gap to PDF rect via shared utility: image bbox -> pt bbox -> canonical
                        # Pt bbox for gap: [gap_x0/scale, y_top_img/scale, gap_x1/scale, (y_top+h)/scale]
                        gap_x1 = gap_x0 + gap_width_img
                        y1_img = y_top_img + h_img
                        x0_pt = gap_x0 / scale
                        y0_pt = y_top_img / scale
                        x1_pt = gap_x1 / scale
                        y1_pt = y1_img / scale
                        h_can_initial = h_img / scale
                        # Height clamping as before (preserve y based on original h, height 12 if >20)
                        h_clamped = 12.0 if h_can_initial > 20 else h_can_initial
                        if not all(math.isfinite(v) for v in (x0_pt, y0_pt, x1_pt, y1_pt)):
                            continue
                        try:
                            base = pdf_top_left_bbox_to_canonical(x0_pt, y0_pt, x1_pt, y1_pt, page_height)
                            # base already has width=gap_width_pt and height=h_can_initial
                            # Override height if clamped, keep y from base (which uses original h)
                            rect = PdfRect(
                                x=round(base.x, 2),
                                y=round(base.y, 2),
                                width=round(base.width, 2),
                                height=round(h_clamped, 2),
                            )
                        except Exception:
                            continue
                        conf = float(self._cfg.text_context_gap_confidence)
                        if has_paren:
                            conf = min(1.0, conf + 0.05)
                        cands.append(
                            PdfFieldCandidate(
                                pageIndex=page_idx,
                                rect=rect,
                                candidateType="INLINE_BLANK",
                                sources=["OCR"],
                                confidence=conf,
                                metadata={
                                    "text_before": text_before[-40:],
                                    "text_after": text_after[:40],
                                    "gap_width": round(gap_width_pt, 2),
                                    "has_paren_number": has_paren,
                                    "ocr_language": self._cfg.ocr_language,
                                },
                            )
                        )
        finally:
            doc.close()

        return cands

    def _words_to_candidate(
        self,
        line_words: list[dict[str, Any]],
        match: re.Match,
        line_text: str,
        page_idx: int,
        page_width: float,
        page_height: float,
        scale: float,
        is_dot: bool = False,
    ) -> PdfFieldCandidate | None:
        # For underscore/dot, we need to estimate bbox of matched substring
        # We have line_text built from OCR words joined by spaces, but we don't have char-level bbox
        # For simplicity, estimate bbox from line bbox and match position
        # Get line bbox from words
        xs0 = [w["bbox"][0] for w in line_words]
        ys0 = [w["bbox"][1] for w in line_words]
        xs1 = [w["bbox"][2] for w in line_words]
        ys1 = [w["bbox"][3] for w in line_words]
        line_x0 = min(xs0)
        line_y0 = min(ys0)
        line_x1 = max(xs1)
        line_y1 = max(ys1)
        line_width_img = line_x1 - line_x0
        line_text_len = len(line_text)
        if line_text_len == 0 or line_width_img <= 0:
            return None
        # Estimate char width
        avg_char_w = line_width_img / line_text_len
        start, end = match.span()
        match_len = end - start
        # Estimate bbox for match
        x0_img = line_x0 + start * avg_char_w
        x1_img = x0_img + match_len * avg_char_w
        y0_img = line_y0
        y1_img = line_y1
        w_img = x1_img - x0_img
        h_img = y1_img - y0_img
        if h_img <= 0:
            h_img = 10 * scale
        # Convert to PDF via shared utility: image bbox -> pt bbox -> canonical
        x0_pt = x0_img / scale
        y0_pt = y0_img / scale
        x1_pt = x1_img / scale
        y1_pt = y1_img / scale
        if not all(math.isfinite(v) for v in (x0_pt, y0_pt, x1_pt, y1_pt, page_height)):
            return None
        w_can = (x1_pt - x0_pt)
        # Preserve existing width clamp logic (height not clamped here)
        if w_can < self._cfg.text_min_blank_width_pt or w_can > self._cfg.text_max_blank_width_pt:
            return None
        try:
            base = pdf_top_left_bbox_to_canonical(x0_pt, y0_pt, x1_pt, y1_pt, page_height)
            rect = PdfRect(
                x=round(base.x, 2), y=round(base.y, 2), width=round(base.width, 2), height=round(base.height, 2)
            )
        except Exception:
            return None
        conf = float(self._cfg.text_context_underscore_confidence if not is_dot else self._cfg.text_context_min_confidence)
        has_paren = bool(self._paren_re.search(line_text[max(0, start - 20) : end + 20]))
        return PdfFieldCandidate(
            pageIndex=page_idx,
            rect=rect,
            candidateType="INLINE_BLANK",
            sources=["OCR"],
            confidence=conf,
            metadata={
                "text_before": line_text[:start].strip()[-30:],
                "text_after": line_text[end:].strip()[:30],
                "matched_text": match.group()[:20],
                "blank_char_count": match_len,
                "has_paren_number": has_paren,
                "ocr_language": self._cfg.ocr_language,
            },
        )
