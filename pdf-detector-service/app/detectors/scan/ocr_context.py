"""OCR-as-context enrichment for scan-page blanks.

OCR words come from the already-computed ``TextLayer`` (``DocumentTextService``
extracts native text and OCRs pages without meaningful native text once per
``detect_all`` request; the scan layer never triggers a second OCR pass).

The enrichment is deliberately conservative:
- it NEVER creates or removes a candidate;
- it NEVER decides geometry;
- it only nudges confidence up by a bounded amount when there is clear OCR
  text on BOTH sides of a blank at the same vertical band;
- missing/empty OCR is a best-effort no-op.
"""
from __future__ import annotations

from typing import Any

from app.detectors.base import PdfFieldCandidate
from app.text.types import TextLayer, TextSource

# Bounded confidence adjustment (never reaches 1.0).
OCR_CONTEXT_BOOST = 0.05
OCR_CONTEXT_MAX_CONFIDENCE = 0.90
# Horizontal tolerance for "context word ends before the blank" / "starts
# after the blank" (pt). OCR bboxes are padded, so a small gap is allowed.
OCR_CONTEXT_GAP_PT = 10.0


def ocr_words_for_page(text_layer: TextLayer | None, page_index: int) -> list[Any]:
    """OCR words of one page from the shared TextLayer.

    Only ``TextSource.OCR`` words are returned; pages with meaningful native
    text (DIGITAL track) have none by construction.
    """
    if text_layer is None:
        return []
    for page in text_layer.pages:
        if page.page_index == page_index:
            return [w for w in page.words if w.source == TextSource.OCR]
    return []


def _band_overlap(y0: float, h0: float, y1: float, h1: float) -> bool:
    """True when two canonical bottom-left rects share vertical space."""
    return max(y0, y1) < min(y0 + h0, y1 + h1) + 0.5


def enrich_with_ocr_context(
    candidates: list[PdfFieldCandidate],
    words: list[Any],
) -> tuple[list[PdfFieldCandidate], int]:
    """Bounded confidence enrichment. Returns (candidates, boosted_count).

    A candidate is boosted only when it has an OCR word ending shortly
    before its left edge AND an OCR word starting shortly after its right
    edge at the same vertical band — i.e. an inline blank in a real text
    row. Candidates without such context are returned unchanged.
    """
    if not candidates or not words:
        return list(candidates), 0

    boosted = 0
    out: list[PdfFieldCandidate] = []
    for cand in candidates:
        r = cand.rect
        has_left = False
        has_right = False
        for w in words:
            wb = w.bbox
            if not _band_overlap(r.y, r.height, wb.y, wb.height):
                continue
            word_right = wb.x + wb.width
            if word_right <= r.x + OCR_CONTEXT_GAP_PT:
                has_left = True
            elif wb.x >= (r.x + r.width) - OCR_CONTEXT_GAP_PT:
                has_right = True
            if has_left and has_right:
                break
        if has_left and has_right:
            new_conf = min(OCR_CONTEXT_MAX_CONFIDENCE, cand.confidence + OCR_CONTEXT_BOOST)
            if new_conf > cand.confidence:
                cand = cand.model_copy(update={"confidence": round(new_conf, 3)})
                boosted += 1
        out.append(cand)
    return out, boosted