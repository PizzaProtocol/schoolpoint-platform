"""PdfNativeTextExtractor — Phase 4.3.

Extracts native PDF text via PyMuPDF rawdict into Unified Text Model.
No OCR, no rendering, no heavy deps. Pure python + pymupdf + coords utility.
"""
from __future__ import annotations

import math
from typing import Any

import fitz

from app.exceptions import InvalidPdfError
from app.services.pdf_renderer import assert_pdf_page_count
from app.schemas.detection import PdfRect
from app.text.coords import pdf_top_left_bbox_to_canonical
from app.text.types import CoordinateSpace, TextLayer, TextLine, TextPage, TextSource, TextWord


def _is_finite(v: Any) -> bool:
    try:
        return math.isfinite(float(v))
    except Exception:
        return False


def _union_bbox(bboxes: list[tuple[float, float, float, float]]) -> tuple[float, float, float, float] | None:
    if not bboxes:
        return None
    xs0 = [b[0] for b in bboxes]
    ys0 = [b[1] for b in bboxes]
    xs1 = [b[2] for b in bboxes]
    ys1 = [b[3] for b in bboxes]
    if not all(_is_finite(v) for v in xs0 + ys0 + xs1 + ys1):
        return None
    return (min(xs0), min(ys0), max(xs1), max(ys1))


class PdfNativeTextExtractor:
    """Extracts TextLayer from PDF native text layer."""

    def extract(self, pdf_bytes: bytes) -> TextLayer:
        if not pdf_bytes or not isinstance(pdf_bytes, (bytes, bytearray)):
            raise InvalidPdfError("Empty or invalid PDF bytes")
        try:
            doc = fitz.open(stream=bytes(pdf_bytes), filetype="pdf")
        except Exception as e:
            raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

        try:
            assert_pdf_page_count(len(doc))
            pages: list[TextPage] = []
            total_words = 0
            total_lines = 0
            total_chars = 0
            pages_with_text = 0

            for page_idx in range(len(doc)):
                page = doc[page_idx]
                width = float(page.rect.width)
                height = float(page.rect.height)
                if not _is_finite(width) or not _is_finite(height) or width <= 0 or height <= 0:
                    # malformed page dimensions — isolate
                    width = 595.0
                    height = 842.0

                try:
                    rawdict = page.get_text("rawdict")
                except Exception:
                    # isolate block error, treat as empty page
                    rawdict = {}

                words: list[TextWord] = []
                lines: list[TextLine] = []

                if isinstance(rawdict, dict):
                    blocks_any = rawdict.get("blocks", [])
                    blocks = blocks_any if isinstance(blocks_any, list) else []
                    word_index = 0
                    line_index = 0
                    page_char_count = 0

                    for block in blocks:
                        if not isinstance(block, dict):
                            continue
                        if block.get("type") != 0:
                            continue
                        block_lines = block.get("lines", [])
                        if not isinstance(block_lines, list):
                            continue
                        for line_dict in block_lines:
                            if not isinstance(line_dict, dict):
                                continue
                            # Collect line-level words
                            line_words: list[TextWord] = []
                            line_char_bboxes: list[tuple[float, float, float, float]] = []
                            line_text_parts: list[str] = []

                            spans = line_dict.get("spans", [])
                            if not isinstance(spans, list):
                                spans = []

                            # For each span, group chars into words
                            for span in spans:
                                if not isinstance(span, dict):
                                    continue
                                chars = span.get("chars", [])
                                span_text_fallback = span.get("text", "")
                                # span bbox for fallback if chars empty
                                span_bbox = span.get("bbox", line_dict.get("bbox", [0, 0, 0, 0]))

                                if isinstance(chars, list) and len(chars) > 0:
                                    # Group chars by whitespace
                                    cur_chars: list[dict[str, Any]] = []
                                    cur_bboxes: list[tuple[float, float, float, float]] = []
                                    cur_text = ""

                                    def flush_word():
                                        nonlocal cur_chars, cur_bboxes, cur_text, word_index, line_words, line_char_bboxes, line_text_parts, total_chars, page_char_count
                                        if not cur_text.strip():
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        text = cur_text
                                        # filter out pure whitespace words
                                        if not text.strip():
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        # union bbox in top-left pt
                                        ub = _union_bbox(cur_bboxes)
                                        if ub is None:
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        x0, y0, x1, y1 = ub
                                        if not all(_is_finite(v) for v in (x0, y0, x1, y1)):
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        if x1 <= x0 or y1 <= y0:
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        # Convert via utility
                                        try:
                                            rect = pdf_top_left_bbox_to_canonical(x0, y0, x1, y1, height)
                                        except Exception:
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        # validate rect
                                        if rect.width <= 0 or rect.height <= 0:
                                            cur_chars = []
                                            cur_bboxes = []
                                            cur_text = ""
                                            return
                                        wid = f"page:{page_idx}:word:{word_index}"
                                        word_index += 1
                                        w = TextWord(
                                            id=wid,
                                            text=text,
                                            bbox=rect,
                                            confidence=None,
                                            source=TextSource.PDF_NATIVE,
                                            coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
                                            page_index=page_idx,
                                            language=None,
                                        )
                                        line_words.append(w)
                                        words.append(w)
                                        line_char_bboxes.extend(cur_bboxes)
                                        line_text_parts.append(text)
                                        total_chars += len(text)
                                        page_char_count += len(text)
                                        cur_chars = []
                                        cur_bboxes = []
                                        cur_text = ""

                                    for ch in chars:
                                        if not isinstance(ch, dict):
                                            continue
                                        c = ch.get("c", "")
                                        if c is None:
                                            c = ""
                                        # Some PDFs have ligatures like "ﬁ" as single char containing multiple letters
                                        # Keep as is; do not split
                                        bbox = ch.get("bbox", None)
                                        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                                            # skip malformed char bbox but keep text for grouping?
                                            # If whitespace char, flush
                                            if isinstance(c, str) and c.strip() == "":
                                                # whitespace without bbox still splits
                                                flush_word()
                                                continue
                                            # otherwise skip char
                                            continue
                                        try:
                                            bx0, by0, bx1, by1 = (float(v) for v in bbox)
                                        except Exception:
                                            continue
                                        # whitespace handling
                                        if isinstance(c, str) and c == "" :
                                            continue
                                        # c may be space or whitespace
                                        if c.strip() == "" and c != "":
                                            # whitespace char -> flush current word, not include space as word
                                            flush_word()
                                            continue
                                        # Also handle actual space " "
                                        if c == " ":
                                            flush_word()
                                            continue
                                        # Normal char
                                        # c may be multi-char ligature, keep as is but bbox is for whole ligature
                                        # For word grouping, ligature is part of word
                                        cur_text += c
                                        cur_bboxes.append((bx0, by0, bx1, by1))
                                        cur_chars.append(ch)
                                    # end of span chars loop
                                    flush_word()
                                    # If span had no chars but has text fallback, handle below
                                    if not line_words and not cur_text and isinstance(span_text_fallback, str) and span_text_fallback.strip():
                                        # fallback to span text as single word if chars were empty
                                        # Use span bbox
                                        try:
                                            if isinstance(span_bbox, (list, tuple)) and len(span_bbox) == 4:
                                                sx0, sy0, sx1, sy1 = (float(v) for v in span_bbox)
                                                if sx1 > sx0 and sy1 > sy0:
                                                    rect = pdf_top_left_bbox_to_canonical(sx0, sy0, sx1, sy1, height)
                                                    wid = f"page:{page_idx}:word:{word_index}"
                                                    word_index += 1
                                                    w = TextWord(id=wid, text=span_text_fallback.strip(), bbox=rect, confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=page_idx)
                                                    line_words.append(w)
                                                    words.append(w)
                                                    line_char_bboxes.append((sx0, sy0, sx1, sy1))
                                                    line_text_parts.append(span_text_fallback.strip())
                                        except Exception:
                                            pass
                                else:
                                    # No chars, fallback to span text
                                    if isinstance(span_text_fallback, str) and span_text_fallback.strip():
                                        txt = span_text_fallback.strip()
                                        # Split span text by whitespace into words
                                        # Keep bbox approximate: use span bbox for each word? For fallback, split span bbox proportionally
                                        if isinstance(span_bbox, (list, tuple)) and len(span_bbox) == 4:
                                            try:
                                                sx0, sy0, sx1, sy1 = (float(v) for v in span_bbox)
                                                if sx1 > sx0 and sy1 > sy0:
                                                    parts = txt.split()
                                                    if len(parts) >= 1:
                                                        span_w = sx1 - sx0
                                                        # estimate char width
                                                        # distribute equally for fallback
                                                        cur_x = sx0
                                                        width_per_char = span_w / max(len(txt), 1)
                                                        for part in parts:
                                                            # Find part position in txt
                                                            # approximate bbox for part
                                                            idx = txt.find(part)
                                                            if idx < 0:
                                                                idx = 0
                                                            px0 = sx0 + idx * width_per_char
                                                            px1 = px0 + len(part) * width_per_char
                                                            # clamp
                                                            px1 = min(px1, sx1)
                                                            try:
                                                                rect = pdf_top_left_bbox_to_canonical(px0, sy0, px1, sy1, height)
                                                                wid = f"page:{page_idx}:word:{word_index}"
                                                                word_index += 1
                                                                w = TextWord(id=wid, text=part, bbox=rect, confidence=None, source=TextSource.PDF_NATIVE, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=page_idx)
                                                                line_words.append(w)
                                                                words.append(w)
                                                                line_char_bboxes.append((px0, sy0, px1, sy1))
                                                                line_text_parts.append(part)
                                                                total_chars += len(part)
                                                                page_char_count += len(part)
                                                            except Exception:
                                                                continue
                                            except Exception:
                                                pass

                            # After processing spans for this line, create TextLine if we have words
                            if line_words:
                                # Line bbox: union of word top-left bboxes before conversion? We have char bboxes in top-left
                                # Compute line bbox top-left union
                                if line_char_bboxes:
                                    ub_line = _union_bbox(line_char_bboxes)
                                    if ub_line is not None:
                                        lx0, ly0, lx1, ly1 = ub_line
                                        try:
                                            line_rect = pdf_top_left_bbox_to_canonical(lx0, ly0, lx1, ly1, height)
                                        except Exception:
                                            # fallback to line_dict bbox
                                            try:
                                                lb = line_dict.get("bbox", [lx0, ly0, lx1, ly1])
                                                if isinstance(lb, (list, tuple)) and len(lb) == 4:
                                                    lx0f, ly0f, lx1f, ly1f = (float(v) for v in lb)
                                                    line_rect = pdf_top_left_bbox_to_canonical(lx0f, ly0f, lx1f, ly1f, height)
                                                else:
                                                    continue
                                            except Exception:
                                                continue
                                    else:
                                        continue
                                else:
                                    # fallback to line bbox
                                    lb = line_dict.get("bbox")
                                    if not isinstance(lb, (list, tuple)) or len(lb) != 4:
                                        continue
                                    try:
                                        lx0, ly0, lx1, ly1 = (float(v) for v in lb)
                                        line_rect = pdf_top_left_bbox_to_canonical(lx0, ly0, lx1, ly1, height)
                                    except Exception:
                                        continue

                                line_text = " ".join(line_text_parts)
                                lid = f"page:{page_idx}:line:{line_index}"
                                line_index += 1
                                line = TextLine(
                                    id=lid,
                                    text=line_text,
                                    bbox=line_rect,
                                    words=tuple(line_words),
                                    page_index=page_idx,
                                    source=TextSource.PDF_NATIVE,
                                    coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
                                )
                                lines.append(line)
                            # else no words on this line -> skip line creation (empty line not needed)

                # Build TextPage
                # Even if no words/lines, page exists
                text_page = TextPage(
                    page_index=page_idx,
                    width=width,
                    height=height,
                    coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
                    words=tuple(words),
                    lines=tuple(lines),
                    source=TextSource.PDF_NATIVE,
                )
                pages.append(text_page)
                total_words += len(words)
                total_lines += len(lines)
                if len(words) > 0:
                    pages_with_text += 1

            # Diagnostics
            native_text_pages = pages_with_text
            diagnostics: tuple[tuple[str, object], ...] = (
                ("native_text_pages", native_text_pages),
                ("pages_with_text", pages_with_text),
                ("total_words", total_words),
                ("total_lines", total_lines),
                ("total_chars", total_chars),
                ("total_pages", len(pages)),
            )

            layer_source = TextSource.PDF_NATIVE if len(pages) > 0 else TextSource.PDF_NATIVE
            layer = TextLayer(pages=tuple(pages), source=layer_source, language=None, diagnostics=diagnostics)
            return layer
        finally:
            doc.close()

