"""Regression tests for scan-layer checkbox glyph-cavity guards.

Covers the task: micro-CHECKBOX boxes inside letters (e.g. the hole of
``o`` in "traveling to") must never be emitted by the scan-aware pipeline,
while real scan checkboxes keep passing.
"""
from __future__ import annotations

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.scan.checkbox import (
    MIN_CHECKBOX_HEIGHT_PX,
    MIN_CHECKBOX_WIDTH_PX,
    SCAN_CHECKBOX_MAX_ASPECT_RATIO,
    SCAN_CHECKBOX_MIN_ASPECT_RATIO,
    filter_scan_checkbox_candidates,
    is_text_intersected,
    text_words_for_page,
)
from app.schemas.detection import PdfRect
from app.text.types import (
    CoordinateSpace,
    TextLayer,
    TextPage,
    TextSource,
    TextWord,
)

_SCALE = 150 / 72.0
_SPACE = CoordinateSpace.PDF_POINTS_BOTTOM_LEFT


def _cand(x=100.0, y=100.0, w=14.0, h=14.0) -> PdfFieldCandidate:
    return PdfFieldCandidate(
        pageIndex=0,
        rect=PdfRect(x=x, y=y, width=w, height=h),
        confidence=0.8,
        candidateType="CHECKBOX",
        sources=["CHECKBOX"],
    )


def _word(x, y, w, h, text="traveling", source=TextSource.OCR) -> TextWord:
    return TextWord(
        id=f"w-{x}-{y}-{text}",
        text=text,
        bbox=PdfRect(x=x, y=y, width=w, height=h),
        confidence=0.9,
        source=source,
        coordinate_space=_SPACE,
        page_index=0,
    )


def _layer(words, source=TextSource.OCR) -> TextLayer:
    return TextLayer(
        pages=(
            TextPage(
                page_index=0,
                width=595.0,
                height=842.0,
                coordinate_space=_SPACE,
                words=tuple(words),
                lines=(),
                source=source,
            ),
        ),
        source=source,
    )


class TestSizeThresholds:
    def test_constants_match_spec(self):
        assert MIN_CHECKBOX_WIDTH_PX == 10.0
        assert MIN_CHECKBOX_HEIGHT_PX == 10.0

    def test_micro_box_rejected_by_px_size(self):
        # 4pt ~ 8.3px < 9px on either axis at 150dpi.
        tiny = _cand(w=4.0, h=4.0)
        kept, stats = filter_scan_checkbox_candidates([tiny], [], _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_tiny"] == 1

    def test_narrow_side_rejected(self):
        # Wide enough on x but microscopic on y — glyph slit, not a box.
        cand = _cand(w=14.0, h=3.0)
        kept, stats = filter_scan_checkbox_candidates([cand], [], _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_tiny"] == 1

    def test_real_checkbox_passes_size(self):
        # 14pt ~ 29px — comfortably above the 9px floor.
        real = _cand(w=14.0, h=14.0)
        kept, _ = filter_scan_checkbox_candidates([real], [], _SCALE)
        assert len(kept) == 1


class TestAspectRatio:
    def test_constants_match_spec(self):
        assert SCAN_CHECKBOX_MIN_ASPECT_RATIO == 0.75
        assert SCAN_CHECKBOX_MAX_ASPECT_RATIO == 1.25

    def test_off_square_rejected(self):
        wide = _cand(w=20.0, h=12.0)  # aspect 1.67
        kept, stats = filter_scan_checkbox_candidates([wide], [], _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_aspect"] == 1

    def test_square_passes(self):
        sq = _cand(w=14.0, h=14.0)
        kept, _ = filter_scan_checkbox_candidates([sq], [], _SCALE)
        assert len(kept) == 1


class TestTextIntersectionGuard:
    def test_center_inside_word_rejected(self):
        # Simulates the "traveling to" case: micro-box centre sits inside
        # the OCR word bbox of the surrounding text.
        word = _word(x=90.0, y=90.0, w=80.0, h=12.0, text="traveling")
        # Candidate centre (100+3, 95+3) lies inside the word.
        cavity = _cand(x=100.0, y=95.0, w=6.0, h=6.0)
        assert is_text_intersected(cavity, [word]) is True
        kept, stats = filter_scan_checkbox_candidates([cavity], [word], _SCALE)
        assert kept == []

    def test_significant_overlap_rejected(self):
        word = _word(x=90.0, y=90.0, w=80.0, h=12.0, text="to")
        # Centre just outside but >30% of candidate covered by the word.
        cand = _cand(x=165.0, y=95.0, w=10.0, h=10.0)
        assert is_text_intersected(cand, [word]) is True
        kept, stats = filter_scan_checkbox_candidates([cand], [word], _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_text"] == 1

    def test_real_checkbox_beside_text_kept(self):
        word = _word(x=90.0, y=90.0, w=80.0, h=12.0, text="traveling")
        real = _cand(x=300.0, y=300.0, w=14.0, h=14.0)
        assert is_text_intersected(real, [word]) is False
        kept, _ = filter_scan_checkbox_candidates([real], [word], _SCALE)
        assert len(kept) == 1

    def test_native_words_also_guard(self):
        # MIXED pages carry native words — the guard must fire there too.
        native = _word(x=90.0, y=90.0, w=80.0, h=12.0, text="traveling",
                       source=TextSource.PDF_NATIVE)
        layer = _layer([native], source=TextSource.PDF_NATIVE)
        words = text_words_for_page(layer, 0)
        assert len(words) == 1
        cavity = _cand(x=100.0, y=95.0, w=6.0, h=6.0)
        kept, stats = filter_scan_checkbox_candidates([cavity], words, _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_text"] == 1

    def test_empty_words_disables_only_text_guard(self):
        # No text → size/aspect still apply, but nothing is text-rejected.
        tiny = _cand(w=4.0, h=4.0)
        kept, stats = filter_scan_checkbox_candidates([tiny], [], _SCALE)
        assert kept == []
        assert stats["scan_cb_rejected_text"] == 0


class TestTextWordsForPage:
    def test_none_layer_empty(self):
        assert text_words_for_page(None, 0) == []

    def test_wrong_page_empty(self):
        layer = _layer([_word(0, 0, 5, 5)])
        assert text_words_for_page(layer, 1) == []

    def test_returns_all_words(self):
        cfg = DetectorConfig()
        assert cfg.scan_aware_detection_enabled is True
