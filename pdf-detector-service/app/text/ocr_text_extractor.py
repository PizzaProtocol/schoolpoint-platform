"""OcrTextExtractor — Phase 4.4.

OCR as Text Layer extractor using existing OcrEngine and PhotoTransform.
Stateless, request-local, no globals.
"""
from __future__ import annotations

import math
import time
from typing import Any

import fitz
import numpy as np

from app.detector.config import DetectorConfig
from app.exceptions import InvalidPdfError
from app.services.pdf_renderer import assert_pdf_page_count, check_page_render_limits
from app.schemas.detection import PdfRect
from app.services.image_preprocessing import DecodedImage, PhotoTransform
from app.text.coords import pdf_top_left_bbox_to_canonical
from app.text.ocr_engine import OcrEngine, OcrWord, get_ocr_engine
from app.text.types import CoordinateSpace, TextLayer, TextLine, TextPage, TextSource, TextWord


def _transform_point_det_to_orig(x_det: float, y_det: float, decoded: DecodedImage) -> tuple[float, float]:
    """Det pixels (top-left) -> original pixels via inverse PhotoTransform.

    Mirrors ImageDetectionEngine._apply_inverse_transforms but for 2D points.
    Steps: det -> proc (resize) -> orig (inverse perspective -> inverse deskew)
    """
    pt = decoded.photo_transform
    # det -> proc via resize scale
    try:
        det_w = float(decoded.det_width)
        det_h = float(decoded.det_height)
        proc_w = float(getattr(pt, "processed_width", decoded.orig_width) or decoded.orig_width)
        proc_h = float(getattr(pt, "processed_height", decoded.orig_height) or decoded.orig_height)
        sx = proc_w / det_w if det_w else 1.0
        sy = proc_h / det_h if det_h else 1.0
        x_proc = x_det * sx
        y_proc = y_det * sy
    except Exception:
        x_proc, y_proc = x_det, y_det

    x, y = x_proc, y_proc
    # inverse perspective (3x3 homography)
    inv_p = getattr(pt, "inv_perspective_matrix", None)
    if inv_p is not None:
        try:
            p = inv_p @ np.array([x, y, 1.0], dtype=float)
            if float(p[2]) != 0:
                p = p / p[2]
            x, y = float(p[0]), float(p[1])
        except Exception:
            pass
    # inverse deskew (2x3 affine)
    inv_d = getattr(pt, "inv_deskew_matrix", None)
    if inv_d is not None:
        try:
            x_new = float(inv_d[0, 0] * x + inv_d[0, 1] * y + inv_d[0, 2])
            y_new = float(inv_d[1, 0] * x + inv_d[1, 1] * y + inv_d[1, 2])
            x, y = x_new, y_new
        except Exception:
            pass
    return x, y


def _transform_bbox_det_to_orig(bbox: list[float], decoded: DecodedImage) -> list[float]:
    """Transform bbox [x0,y0,x1,y1] det -> orig, return axis-aligned bbox in orig."""
    x0, y0, x1, y1 = bbox
    corners_det = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    corners_orig = [_transform_point_det_to_orig(x, y, decoded) for x, y in corners_det]
    xs = [c[0] for c in corners_orig]
    ys = [c[1] for c in corners_orig]
    return [min(xs), min(ys), max(xs), max(ys)]


_TRAILING_PUNCT_CHARS = frozenset("?!.,")

# Pixel padding added to the merged box right edge so the trailing mark
# (e.g. `?`) is fully covered — the proportional slice ends mid-glyph.
_TRAILING_PUNCT_PAD = 4.0


def _is_trailing_punct_token(tok: str) -> bool:
    """True if token consists solely of end-of-sentence punctuation.

    Covers the RapidOCR case where `?`/`!`/`.`/`,` at line end becomes an
    independent whitespace-separated token with its own bbox slice.
    """
    return bool(tok) and all(ch in _TRAILING_PUNCT_CHARS for ch in tok)


def _merge_trailing_punct(
    pieces: list[tuple[str, list[float]]],
) -> list[tuple[str, list[float]]]:
    """Fold trailing punctuation-only piece(s) into the previous word piece.

    Text is glued without space; the previous bbox is expanded to the right
    edge of the punctuation slice plus a small pixel pad so the mark glyph
    is covered in full (native browser selection then captures it at 100%).
    Iterates to handle stacked marks split apart (e.g. `word ? ?`).
    """
    out = pieces
    while len(out) >= 2 and _is_trailing_punct_token(out[-1][0]):
        prev_text, prev_bbox = out[-2]
        last_text, last_bbox = out[-1]
        merged = (
            prev_text + last_text,
            [prev_bbox[0], prev_bbox[1], last_bbox[2] + _TRAILING_PUNCT_PAD, prev_bbox[3]],
        )
        out = [*out[:-2], merged]
    return out


def _split_line_into_words(text: str, x0: float, y0: float, x1: float, y1: float) -> list[tuple[str, list[float]]]:
    """Split a RapidOCR line record into word tokens with sub-bboxes.

    RapidOCR emits one record per detected text LINE (whole-line text + union
    bbox), but TextLayer spans are word-granular: a line-level span makes a
    partial-line selection copy the whole line and misplaces per-word hit
    geometry. Width is distributed proportionally to token lengths with an
    explicit narrow gap slice between tokens, so the pieces fully partition
    [x0, x1] with no gaps (a selection starting between words still lands on
    a span; order/adjacency is exact). Single-token input (including CJK
    without spaces) returns the bbox unchanged. Same proportional-slice
    approximation the codebase already uses in
    TextContextDetector._build_char_bboxes — sufficient for transparent
    selection spans, never for field geometry.
    """
    tokens = text.split()
    if len(tokens) <= 1:
        return [(text, [x0, y0, x1, y1])]
    total_chars = sum(len(t) for t in tokens)
    if total_chars <= 0:
        return [(text, [x0, y0, x1, y1])]
    gap_weight = 0.5  # inter-word gap slice in average-char-width units
    units = total_chars + gap_weight * (len(tokens) - 1)
    width = x1 - x0
    if units <= 0 or width <= 0:
        return [(text, [x0, y0, x1, y1])]
    unit = width / units
    out: list[tuple[str, list[float]]] = []
    cur = x0
    for i, tok in enumerate(tokens):
        w = len(tok) * unit
        out.append((tok, [cur, y0, cur + w, y1]))
        cur += w + (gap_weight * unit if i < len(tokens) - 1 else 0.0)
    # Absorb float drift on the trailing edge so union == original bbox.
    if out:
        t, b = out[-1]
        out[-1] = (t, [b[0], b[1], x1, b[3]])
    # Fold a trailing punctuation-only token (RapidOCR `?`/`!`/`.`/`,`) into
    # the previous word so the frontend gets one box incl. the end mark.
    return _merge_trailing_punct(out)


def _group_words_into_lines(words: list[TextWord]) -> list[list[TextWord]]:
    """Group words into lines via y overlap. Returns list of lines (each sorted left->right)."""
    if not words:
        return []
    # Sort by y then x for deterministic
    sorted_words = sorted(words, key=lambda w: (w.bbox.y, w.bbox.x))
    lines: list[list[TextWord]] = []
    for w in sorted_words:
        y_center = w.bbox.y + w.bbox.height / 2
        placed = False
        for line in lines:
            # avg y center of line
            line_y = sum(ww.bbox.y + ww.bbox.height / 2 for ww in line) / len(line)
            line_h = sum(ww.bbox.height for ww in line) / len(line)
            tol = max(8.0, line_h * 0.5)
            if abs(y_center - line_y) < tol:
                line.append(w)
                placed = True
                break
        if not placed:
            lines.append([w])
    # sort each line left->right
    for line in lines:
        line.sort(key=lambda w: w.bbox.x)
    # sort lines top->bottom (y)
    lines.sort(key=lambda l: min(w.bbox.y for w in l))
    return lines


class OcrTextExtractor:
    """OCR Text Layer extractor. Stateless, request-local."""

    def __init__(self, engine: OcrEngine | None = None, config: DetectorConfig | None = None):
        self._engine = engine
        self._cfg = config or DetectorConfig()

    def _get_engine(self) -> OcrEngine:
        if self._engine is not None:
            return self._engine
        return get_ocr_engine()

    def extract_image(
        self,
        decoded: DecodedImage,
        *,
        page_index: int = 0,
        language: str | None = None,
    ) -> TextPage:
        """Extract TextPage from DecodedImage (image OCR)."""
        if not isinstance(decoded, DecodedImage):
            raise ValueError("decoded must be DecodedImage")
        # Validate decoded
        if decoded.gray_det is None or not isinstance(decoded.gray_det, np.ndarray):
            raise ValueError("DecodedImage.gray_det missing")
        t0 = time.monotonic()
        engine = self._get_engine()
        lang = language if language is not None else self._cfg.ocr_language
        # OCR on detection image (gray_det)
        # engine.recognize expects np.ndarray (BGR/RGB or gray) — gray_det is gray, but RapidOCR handles it
        # For stub, returns []
        try:
            # Need BGR for RapidOCR? gray_det is 2D, convert to 3ch if needed? Engine handles gray as well (ndim 2 allowed)
            # Pass as is; RapidOcrAdapter validates ndim 2 or 3
            ocr_words: list[OcrWord] = engine.recognize(decoded.gray_det, lang)  # type: ignore[arg-type]
        except Exception as e:
            # Propagate engine error, do not mask as empty
            raise RuntimeError(f"OCR engine failure: {e}") from e

        # Empty result -> valid empty page
        if not ocr_words:
            return TextPage(
                page_index=page_index,
                width=float(decoded.orig_width),
                height=float(decoded.orig_height),
                coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
                words=(),
                lines=(),
                source=TextSource.OCR,
            )

        # Transform each OCR word bbox det -> orig and create TextWords
        words: list[TextWord] = []
        for idx, ow in enumerate(ocr_words):
            try:
                text = ow.get("text", "")  # type: ignore[union-attr]
                if not isinstance(text, str):
                    text = str(text)
                text = text.strip()
                if not text:
                    continue
                bbox = ow.get("bbox")  # type: ignore[union-attr]
                if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                    continue
                x0, y0, x1, y1 = (float(v) for v in bbox)
                if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                    continue
                if x1 <= x0 or y1 <= y0:
                    # try swap
                    if x0 > x1:
                        x0, x1 = x1, x0
                    if y0 > y1:
                        y0, y1 = y1, y0
                    if x1 <= x0 or y1 <= y0:
                        continue
                # Confidence (shared by all word pieces of this line)
                conf = ow.get("confidence", None)  # type: ignore[union-attr]
                try:
                    conf_f = float(conf) if conf is not None else None
                    if conf_f is not None and not math.isfinite(conf_f):
                        conf_f = None
                    if conf_f is not None:
                        conf_f = max(0.0, min(1.0, conf_f))
                except Exception:
                    conf_f = None
                # RapidOCR lines -> word pieces (split in det space so each
                # piece maps through the inverse photo transform independently)
                for piece_text, piece_bbox in _split_line_into_words(text, x0, y0, x1, y1):
                    try:
                        # Transform to original
                        bbox_orig = _transform_bbox_det_to_orig(piece_bbox, decoded)
                        ox0, oy0, ox1, oy1 = bbox_orig
                        if not all(math.isfinite(v) for v in bbox_orig):
                            continue
                        if ox1 <= ox0 or oy1 <= oy0:
                            continue
                        # Create via direct TextWord (avoid normalizer's image_bbox_to_rect which would re-validate)
                        wid = f"page:{page_index}:word:{len(words)}"
                        # Use PdfRect as generic rect for IMAGE_PIXELS_TOP_LEFT
                        rect = PdfRect(x=ox0, y=oy0, width=ox1 - ox0, height=oy1 - oy0)
                        # Validate via TextWord invariants later, but check bounds now with tolerance
                        w = TextWord(
                            id=wid,
                            text=piece_text,
                            bbox=rect,
                            confidence=conf_f,
                            source=TextSource.OCR,
                            coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
                            page_index=page_index,
                            language=lang,
                        )
                        words.append(w)
                    except Exception:
                        continue
            except Exception:
                continue

        # Group into lines
        line_groups = _group_words_into_lines(words)
        lines: list[TextLine] = []
        for li, grp in enumerate(line_groups):
            if not grp:
                continue
            # line bbox union
            xs0 = [w.bbox.x for w in grp]
            ys0 = [w.bbox.y for w in grp]
            xs1 = [w.bbox.x + w.bbox.width for w in grp]
            ys1 = [w.bbox.y + w.bbox.height for w in grp]
            lx0, ly0, lx1, ly1 = min(xs0), min(ys0), max(xs1), max(ys1)
            line_rect = PdfRect(x=lx0, y=ly0, width=lx1 - lx0, height=ly1 - ly0)
            lid = f"page:{page_index}:line:{li}"
            text = " ".join(w.text for w in grp)
            line = TextLine(
                id=lid,
                text=text,
                bbox=line_rect,
                words=tuple(grp),
                page_index=page_index,
                source=TextSource.OCR,
                coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
            )
            lines.append(line)

        # Re-assign word IDs deterministically based on sorted order (y then x) for stability
        # Already words in y/x order due to grouping? But we assigned IDs in ocr order; for deterministic, reassign
        # Keep as is for now — IDs are based on ocr order which is deterministic from engine (already sorted)
        # To ensure deterministic, sort words by y,x and reassign IDs if needed
        # We will keep original IDs but ensure they are unique; for true deterministic, sort words then re-id
        # Let's sort words for page storage and re-id to page:{idx}:word:{sorted_idx}
        words_sorted = sorted(words, key=lambda w: (w.bbox.y, w.bbox.x))
        # Rebuild words with new IDs if order changed
        # But TextWord is frozen, need recreate
        if words_sorted != words:
            new_words: list[TextWord] = []
            old_to_new: dict[str, TextWord] = {}
            for new_idx, w in enumerate(words_sorted):
                new_id = f"page:{page_index}:word:{new_idx}"
                nw = TextWord(id=new_id, text=w.text, bbox=w.bbox, confidence=w.confidence, source=w.source, coordinate_space=w.coordinate_space, page_index=w.page_index, language=w.language)
                new_words.append(nw)
                old_to_new[w.id] = nw
            # Remap lines to new word objects
            new_lines: list[TextLine] = []
            for line in lines:
                remapped = tuple(old_to_new.get(w.id, w) for w in line.words)
                # Need new line bbox same but words updated
                # Keep line id based on its order
                new_lines.append(TextLine(id=line.id, text=line.text, bbox=line.bbox, words=remapped, page_index=line.page_index, source=line.source, coordinate_space=line.coordinate_space))
            words = new_words
            lines = new_lines

        page = TextPage(
            page_index=page_index,
            width=float(decoded.orig_width),
            height=float(decoded.orig_height),
            coordinate_space=CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
            words=tuple(words),
            lines=tuple(lines),
            source=TextSource.OCR,
        )
        return page

    def extract_pdf(
        self,
        pdf_bytes: bytes,
        *,
        language: str | None = None,
        dpi: int | None = None,
    ) -> TextLayer:
        """Extract TextLayer for scanned PDF via rendering + OCR.

        Uses existing render path (fitz pixmap at dpi) without creating new renderer.
        Final coordinates are PDF_POINTS_BOTTOM_LEFT via render scale + coords utility.
        """
        if not pdf_bytes or not isinstance(pdf_bytes, (bytes, bytearray)):
            raise InvalidPdfError("Empty PDF bytes")
        try:
            doc = fitz.open(stream=bytes(pdf_bytes), filetype="pdf")
        except Exception as e:
            raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

        try:
            assert_pdf_page_count(len(doc))
            cfg_dpi = dpi if dpi is not None else self._cfg.dpi
            scale = cfg_dpi / 72.0
            lang = language if language is not None else self._cfg.ocr_language
            engine = self._get_engine()
            pages: list[TextPage] = []
            total_words = 0
            total_lines = 0
            for page_idx in range(len(doc)):
                page = doc[page_idx]
                pw = float(page.rect.width)
                ph = float(page.rect.height)
                check_page_render_limits(pw, ph, cfg_dpi)
                # Render page to pixmap
                try:
                    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                    if pix.n == 3:
                        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
                    elif pix.n == 4:
                        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 4)[:, :, :3]
                    else:
                        img = None
                except Exception:
                    img = None
                if img is None or img.size == 0:
                    # empty page
                    pages.append(TextPage(page_index=page_idx, width=pw, height=ph, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(), lines=(), source=TextSource.OCR))
                    continue
                # OCR on rendered image (no photo preprocessing for PDF path; detection == rendered)
                try:
                    ocr_words: list[OcrWord] = engine.recognize(img, lang)  # type: ignore[arg-type]
                except Exception as e:
                    raise RuntimeError(f"OCR engine failure on page {page_idx}: {e}") from e
                if not ocr_words:
                    pages.append(TextPage(page_index=page_idx, width=pw, height=ph, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(), lines=(), source=TextSource.OCR))
                    continue
                # Map each OCR bbox (image pixels) -> PDF top-left pt -> canonical
                words: list[TextWord] = []
                for idx, ow in enumerate(ocr_words):
                    try:
                        text = ow.get("text", "")  # type: ignore
                        if not isinstance(text, str):
                            text = str(text)
                        text = text.strip()
                        if not text:
                            continue
                        bbox = ow.get("bbox")  # type: ignore
                        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                            continue
                        x0, y0, x1, y1 = (float(v) for v in bbox)
                        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                            continue
                        if x1 <= x0 or y1 <= y0:
                            if x0 > x1: x0, x1 = x1, x0
                            if y0 > y1: y0, y1 = y1, y0
                            if x1 <= x0 or y1 <= y0:
                                continue
                        conf = ow.get("confidence", None)  # type: ignore
                        try:
                            conf_f = float(conf) if conf is not None else None
                            if conf_f is not None and not math.isfinite(conf_f):
                                conf_f = None
                            if conf_f is not None:
                                conf_f = max(0.0, min(1.0, conf_f))
                        except Exception:
                            conf_f = None
                        # RapidOCR lines -> word pieces (split in render-px
                        # space, then map each piece to canonical PDF coords)
                        for piece_text, piece_bbox in _split_line_into_words(text, x0, y0, x1, y1):
                            try:
                                px0, py0, px1, py1 = piece_bbox
                                # image px -> pt top-left
                                x0_pt = px0 / scale
                                y0_pt = py0 / scale
                                x1_pt = px1 / scale
                                y1_pt = py1 / scale
                                # to canonical via utility
                                try:
                                    rect = pdf_top_left_bbox_to_canonical(x0_pt, y0_pt, x1_pt, y1_pt, ph)
                                except Exception:
                                    continue
                                wid = f"page:{page_idx}:word:{len(words)}"
                                w = TextWord(id=wid, text=piece_text, bbox=rect, confidence=conf_f, source=TextSource.OCR, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=page_idx, language=lang)
                                words.append(w)
                            except Exception:
                                continue
                    except Exception:
                        continue
                # Group lines in PDF space (y is bottom-left now, but grouping via y)
                line_groups = _group_words_into_lines(words)
                lines: list[TextLine] = []
                for li, grp in enumerate(line_groups):
                    xs0 = [w.bbox.x for w in grp]
                    ys0 = [w.bbox.y for w in grp]
                    xs1 = [w.bbox.x + w.bbox.width for w in grp]
                    ys1 = [w.bbox.y + w.bbox.height for w in grp]
                    lx0, ly0, lx1, ly1 = min(xs0), min(ys0), max(xs1), max(ys1)
                    line_rect = PdfRect(x=lx0, y=ly0, width=lx1 - lx0, height=ly1 - ly0)
                    lid = f"page:{page_idx}:line:{li}"
                    text = " ".join(w.text for w in grp)
                    lines.append(TextLine(id=lid, text=text, bbox=line_rect, words=tuple(grp), page_index=page_idx, source=TextSource.OCR, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT))
                # deterministic re-id as for image path
                words_sorted = sorted(words, key=lambda w: (w.bbox.y, w.bbox.x))
                if words_sorted != words:
                    new_words: list[TextWord] = []
                    mapping: dict[str, TextWord] = {}
                    for new_idx, w in enumerate(words_sorted):
                        new_id = f"page:{page_idx}:word:{new_idx}"
                        nw = TextWord(id=new_id, text=w.text, bbox=w.bbox, confidence=w.confidence, source=w.source, coordinate_space=w.coordinate_space, page_index=w.page_index, language=w.language)
                        new_words.append(nw)
                        mapping[w.id] = nw
                    new_lines: list[TextLine] = []
                    for line in lines:
                        remapped = tuple(mapping.get(w.id, w) for w in line.words)
                        new_lines.append(TextLine(id=line.id, text=line.text, bbox=line.bbox, words=remapped, page_index=line.page_index, source=line.source, coordinate_space=line.coordinate_space))
                    words = new_words
                    lines = new_lines
                page_obj = TextPage(page_index=page_idx, width=pw, height=ph, coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=tuple(words), lines=tuple(lines), source=TextSource.OCR)
                pages.append(page_obj)
                total_words += len(words)
                total_lines += len(lines)

            diagnostics: tuple[tuple[str, object], ...] = (
                ("ocr_engine", self._get_engine().__class__.__name__),
                ("ocr_words", total_words),
                ("ocr_lines", total_lines),
                ("total_pages", len(pages)),
            )
            layer = TextLayer(pages=tuple(pages), source=TextSource.OCR, language=lang, diagnostics=diagnostics)
            return layer
        finally:
            doc.close()
