"""DocumentTextService — Phase 4.5.

Orchestrates PdfNativeTextExtractor and OcrTextExtractor per page.
No global state, no rawdict parsing, no RapidOCR direct.
"""
from __future__ import annotations

import fitz

from app.exceptions import InvalidPdfError
from app.text.ocr_text_extractor import OcrTextExtractor
from app.text.pdf_native_extractor import PdfNativeTextExtractor
from app.text.types import CoordinateSpace, TextLayer, TextLine, TextPage, TextSource, TextWord


def _has_meaningful_text(page: TextPage, min_chars: int = 10, min_words: int = 2) -> bool:
    """Determine if native page has meaningful text.

    Not document-specific, not copy of ocr_detector's total_chars<5 heuristic.
    Uses words/lines and non-whitespace char count.
    """
    if not page.words:
        return False
    # total non-whitespace chars
    total_chars = sum(len(w.text.strip()) for w in page.words if w.text.strip())
    if total_chars >= min_chars:
        return True
    if len(page.words) >= min_words and total_chars >= 5:
        return True
    # also consider lines
    if len(page.lines) >= 1 and total_chars >= 5:
        return True
    return False


class DocumentTextService:
    """Orchestration layer: native vs OCR per page -> TextLayer."""

    def __init__(
        self,
        native_extractor: PdfNativeTextExtractor | None = None,
        ocr_extractor: OcrTextExtractor | None = None,
    ):
        self._native = native_extractor or PdfNativeTextExtractor()
        self._ocr = ocr_extractor or OcrTextExtractor()

    def extract_pdf(
        self,
        pdf_bytes: bytes,
        *,
        language: str | None = None,
        use_ocr: bool = True,
    ) -> TextLayer:
        if not pdf_bytes or not isinstance(pdf_bytes, (bytes, bytearray)):
            raise InvalidPdfError("Empty PDF bytes")
        # Native extraction (may raise InvalidPdfError)
        native_layer = self._native.extract(bytes(pdf_bytes))
        if not use_ocr:
            return native_layer
        # Quick check: if all pages meaningful, no OCR needed
        needs_ocr_indices: list[int] = []
        for page in native_layer.pages:
            if not _has_meaningful_text(page):
                needs_ocr_indices.append(page.page_index)

        if not needs_ocr_indices:
            return native_layer

        # For pages needing OCR, run OCR per page via single-page PDF
        # To avoid per-page PDF creation overhead, we could call ocr_extractor.extract_pdf once and merge,
        # but that would OCR all pages. Instead do per-page.
        ocr_pages: dict[int, TextPage] = {}
        # Open original doc once for dimensions
        try:
            doc = fitz.open(stream=bytes(pdf_bytes), filetype="pdf")
        except Exception as e:
            raise InvalidPdfError(f"Unable to parse PDF: {e}") from e
        try:
            for idx in needs_ocr_indices:
                if idx >= len(doc):
                    continue
                # Create single-page PDF bytes for this page
                single = fitz.open()
                # preserve page size
                rect = doc[idx].rect
                single.new_page(width=rect.width, height=rect.height)
                # Copy page content via insert_pdf
                try:
                    single.delete_page(0)
                    single.insert_pdf(doc, from_page=idx, to_page=idx)
                except Exception:
                    # fallback: create empty page will OCR empty
                    pass
                try:
                    single_bytes = single.tobytes()
                finally:
                    single.close()
                # OCR this single page PDF
                try:
                    ocr_layer = self._ocr.extract_pdf(single_bytes, language=language)
                    if ocr_layer.pages:
                        ocr_page = ocr_layer.pages[0]
                        # Recreate with correct page_index (OcrTextExtractor sets 0 for single doc)
                        corrected_words = []
                        for w in ocr_page.words:
                            corrected_words.append(
                                TextWord(
                                    id=w.id.replace("page:0:", f"page:{idx}:"),
                                    text=w.text,
                                    bbox=w.bbox,
                                    confidence=w.confidence,
                                    source=w.source,
                                    coordinate_space=w.coordinate_space,
                                    page_index=idx,
                                    language=w.language,
                                )
                            )
                        id_map = {old.id: new for old, new in zip(ocr_page.words, corrected_words)}
                        corrected_lines = []
                        for line in ocr_page.lines:
                            new_line_words = tuple(id_map.get(w.id, w) for w in line.words)
                            corrected_lines.append(
                                TextLine(
                                    id=line.id.replace("page:0:", f"page:{idx}:"),
                                    text=line.text,
                                    bbox=line.bbox,
                                    words=new_line_words,
                                    page_index=idx,
                                    source=line.source,
                                    coordinate_space=line.coordinate_space,
                                )
                            )
                        fixed_page = TextPage(
                            page_index=idx,
                            width=ocr_page.width,
                            height=ocr_page.height,
                            coordinate_space=ocr_page.coordinate_space,
                            words=tuple(corrected_words),
                            lines=tuple(corrected_lines),
                            source=ocr_page.source,
                        )
                        ocr_pages[idx] = fixed_page
                    else:
                        # no ocr page -> empty
                        try:
                            rect_tmp = doc[idx].rect
                            pw_tmp, ph_tmp = float(rect_tmp.width), float(rect_tmp.height)
                        except Exception:
                            pw_tmp, ph_tmp = 595.0, 842.0
                        ocr_pages[idx] = TextPage(page_index=idx, width=pw_tmp, height=ph_tmp, coordinate_space=native_layer.pages[idx].coordinate_space if native_layer.pages else CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, words=(), lines=(), source=TextSource.OCR)
                except Exception:
                    # OCR failure on this page -> keep empty OCR page, do not mask as native success
                    # Create empty OCR page to indicate attempt
                    try:
                        rect = doc[idx].rect
                        ocr_pages[idx] = TextPage(page_index=idx, width=float(rect.width), height=float(rect.height), coordinate_space=native_layer.pages[idx].coordinate_space, words=(), lines=(), source=TextSource.OCR)
                    except Exception:
                        pass
        finally:
            doc.close()

        # Merge
        merged_pages: list[TextPage] = []
        ocr_word_count = 0
        ocr_line_count = 0
        for native_page in native_layer.pages:
            idx = native_page.page_index
            if idx in ocr_pages:
                merged_pages.append(ocr_pages[idx])
                ocr_word_count += len(ocr_pages[idx].words)
                ocr_line_count += len(ocr_pages[idx].lines)
            else:
                merged_pages.append(native_page)
        merged_pages.sort(key=lambda p: p.page_index)
        # Determine aggregate source
        sources = {p.source for p in merged_pages}
        if len(sources) == 1:
            agg = next(iter(sources))
        elif TextSource.OCR in sources and TextSource.PDF_NATIVE in sources:
            agg = TextSource.MIXED
        else:
            agg = TextSource.MIXED
        # Merge diagnostics
        native_diag = dict(native_layer.diagnostics) if native_layer.diagnostics else {}
        diagnostics = tuple(
            list(native_layer.diagnostics)
            + [("ocr_pages", len(needs_ocr_indices)), ("ocr_words", ocr_word_count), ("ocr_lines", ocr_line_count), ("aggregate_source", agg.value)]
        )
        return TextLayer(pages=tuple(merged_pages), source=agg, language=language or native_layer.language, diagnostics=diagnostics)

    def extract_image(self, decoded, *, language: str | None = None):
        """For raster images, directly OCR."""
        # decoded is DecodedImage
        ocr_page = self._ocr.extract_image(decoded, page_index=0, language=language)
        layer = TextLayer(pages=(ocr_page,), source=TextSource.OCR, language=language, diagnostics=(("ocr_words", len(ocr_page.words)), ("ocr_lines", len(ocr_page.lines))))
        return layer
