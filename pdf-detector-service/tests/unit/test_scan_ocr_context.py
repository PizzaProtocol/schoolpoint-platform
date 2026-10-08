"""Unit tests for OCR-as-context confidence enrichment."""
import pytest

from app.detectors.base import PdfFieldCandidate
from app.detectors.scan.ocr_context import (
    OCR_CONTEXT_MAX_CONFIDENCE,
    enrich_with_ocr_context,
    ocr_words_for_page,
)
from app.schemas.detection import PdfRect
from app.text.types import (
    CoordinateSpace,
    TextLayer,
    TextPage,
    TextSource,
    TextWord,
)

_SPACE = CoordinateSpace.PDF_POINTS_BOTTOM_LEFT


def _word(page_index, source, x, y, w, h, text="w") -> TextWord:
    return TextWord(
        id=f"w{page_index}-{x}-{y}",
        text=text,
        bbox=PdfRect(x=x, y=y, width=w, height=h),
        confidence=0.9,
        source=source,
        coordinate_space=_SPACE,
        page_index=page_index,
    )


def _layer(words, page_index=0) -> TextLayer:
    return TextLayer(
        pages=(
            TextPage(
                page_index=page_index,
                width=595.0,
                height=842.0,
                coordinate_space=_SPACE,
                words=tuple(words),
                lines=(),
                source=TextSource.OCR,
            ),
        ),
        source=TextSource.OCR,
    )


def _cand(x=100.0, y=200.0, w=150.0, h=15.0, conf=0.8) -> PdfFieldCandidate:
    return PdfFieldCandidate(
        pageIndex=0,
        rect=PdfRect(x=x, y=y, width=w, height=h),
        confidence=conf,
        candidateType="HORIZONTAL_LINE",
        sources=["LINEBLANK"],
    )


class TestOcrWordsForPage:
    def test_none_layer_returns_empty(self):
        assert ocr_words_for_page(None, 0) == []

    def test_only_ocr_words_returned(self):
        native = _word(0, TextSource.PDF_NATIVE, 0, 0, 5, 5)
        ocr = _word(0, TextSource.OCR, 10, 10, 5, 5)
        words = ocr_words_for_page(_layer([native, ocr]), 0)
        assert len(words) == 1
        assert words[0].source == TextSource.OCR

    def test_other_page_excluded(self):
        layer = _layer([], page_index=0)
        assert ocr_words_for_page(layer, 1) == []


class TestEnrichWithOcrContext:
    def test_no_words_no_change(self):
        cands = [_cand()]
        out, boosted = enrich_with_ocr_context(cands, [])
        assert boosted == 0
        assert out[0] is not None and out[0].confidence == pytest.approx(0.8)

    def test_no_candidates_no_boost(self):
        out, boosted = enrich_with_ocr_context([], [])
        assert out == [] and boosted == 0

    def test_left_and_right_words_boost(self):
        words = [
            _word(0, TextSource.OCR, 20, 200, 60, 12),   # ends at 80 <= 100
            _word(0, TextSource.OCR, 260, 200, 60, 12),  # starts at 260 >= 250
        ]
        cands = [_cand(conf=0.8)]
        out, boosted = enrich_with_ocr_context(cands, words)
        assert boosted == 1
        assert out[0].confidence == pytest.approx(0.85)

    def test_boost_is_capped(self):
        words = [
            _word(0, TextSource.OCR, 20, 200, 60, 12),
            _word(0, TextSource.OCR, 260, 200, 60, 12),
        ]
        cands = [_cand(conf=0.89)]
        out, boosted = enrich_with_ocr_context(cands, words)
        assert boosted == 1
        assert out[0].confidence == pytest.approx(OCR_CONTEXT_MAX_CONFIDENCE)

    def test_only_left_word_no_boost(self):
        words = [_word(0, TextSource.OCR, 20, 200, 60, 12)]
        out, boosted = enrich_with_ocr_context([_cand()], words)
        assert boosted == 0
        assert out[0].confidence == pytest.approx(0.8)

    def test_only_right_word_no_boost(self):
        words = [_word(0, TextSource.OCR, 260, 200, 60, 12)]
        out, boosted = enrich_with_ocr_context([_cand()], words)
        assert boosted == 0

    def test_word_on_different_vertical_band_no_boost(self):
        words = [
            _word(0, TextSource.OCR, 20, 80, 60, 12),
            _word(0, TextSource.OCR, 260, 80, 60, 12),
        ]
        out, boosted = enrich_with_ocr_context([_cand()], words)
        assert boosted == 0

    def test_word_inside_blank_gap_not_eligible_as_context(self):
        words = [
            _word(0, TextSource.OCR, 20, 200, 60, 12),
            _word(0, TextSource.OCR, 120, 200, 30, 12),  # inside the blank
        ]
        out, boosted = enrich_with_ocr_context([_cand()], words)
        assert boosted == 0

    def test_original_candidates_untouched(self):
        words = [
            _word(0, TextSource.OCR, 20, 200, 60, 12),
            _word(0, TextSource.OCR, 260, 200, 60, 12),
        ]
        cands = [_cand()]
        enrich_with_ocr_context(cands, words)
        assert cands[0].confidence == pytest.approx(0.8)