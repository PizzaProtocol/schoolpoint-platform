"""Word-split of RapidOCR line records (copy-truncation fix, scope D).

RapidOCR emits one record per detected text LINE; TextLayer spans must be
word-granular so partial-line selections copy exactly the selected words.
"""
# pyright: reportGeneralTypeIssues=false
import numpy as np

from app.services.image_preprocessing import DecodedImage, PhotoDiagnostics, PhotoTransform
from app.text.ocr_text_extractor import OcrTextExtractor, _TRAILING_PUNCT_PAD, _split_line_into_words


class MockEngine:
    def __init__(self, words):  # type: ignore[no-untyped-def]
        self._words = words

    def recognize(self, image, language):  # type: ignore[no-untyped-def]
        return self._words


def _make_decoded(orig_w=1000, orig_h=800):
    gray_orig = np.ones((orig_h, orig_w), dtype=np.uint8) * 255
    gray_det = gray_orig.copy()
    pt = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h, deskew_angle=0.0)
    return DecodedImage(gray_original=gray_orig, gray_det=gray_det, orig_width=orig_w, orig_height=orig_h, det_width=orig_w, det_height=orig_h, was_resized=False, mime="image/png", photo_transform=pt, photo_diagnostics=PhotoDiagnostics())


def test_single_token_unchanged():
    out = _split_line_into_words("Hello", 10, 20, 50, 40)
    assert out == [("Hello", [10, 20, 50, 40])]


def test_cjk_without_spaces_unchanged():
    out = _split_line_into_words("Приветмир", 0, 0, 90, 20)
    assert len(out) == 1 and out[0][0] == "Приветмир"


def test_two_words_partition_bbox():
    out = _split_line_into_words("Hello world", 0, 0, 100, 20)
    assert [t for t, _ in out] == ["Hello", "world"]
    (_, b0), (_, b1) = out
    assert b0[0] == 0  # starts at original left edge
    assert b1[2] == 100  # ends at original right edge (no drift)
    assert b0[2] <= b1[0]  # pieces do not overlap
    assert b0[1] == b1[1] == 0 and b0[3] == b1[3] == 20  # height preserved
    # Longer token gets a wider slice
    assert (b1[2] - b1[0]) >= (b0[2] - b0[0])


def test_multiple_spaces_collapse():
    out = _split_line_into_words("a   b", 0, 0, 60, 20)
    assert [t for t, _ in out] == ["a", "b"]


def test_extractor_splits_line_record_into_words():
    words = [{"text": "Hello world", "bbox": [0, 10, 100, 30], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))  # type: ignore[arg-type]
    page = ext.extract_image(_make_decoded(), page_index=0, language="en")
    assert [w.text for w in page.words] == ["Hello", "world"]
    assert page.words[0].bbox.x == 0
    assert page.words[1].bbox.x + page.words[1].bbox.width == 100
    assert len(page.lines) == 1
    assert page.lines[0].text == "Hello world"
    assert page.words[0].confidence == 0.9


def test_extractor_single_word_record_stable():
    words = [{"text": "Hello", "bbox": [10, 10, 50, 30], "confidence": 0.95}]
    ext = OcrTextExtractor(engine=MockEngine(words))  # type: ignore[arg-type]
    page = ext.extract_image(_make_decoded(), page_index=0, language="en")
    assert len(page.words) == 1 and page.words[0].text == "Hello"


def test_trailing_question_mark_merged_into_word():
    out = _split_line_into_words("Как дела ?", 0, 0, 100, 20)
    assert [t for t, _ in out] == ["Как", "дела?"]
    (_, b0), (_, b1) = out
    assert b1[2] == 100 + _TRAILING_PUNCT_PAD  # pad covers the full mark glyph
    assert b0[2] <= b1[0]


def test_trailing_punct_only_when_last_token():
    out = _split_line_into_words("? Hello", 0, 0, 100, 20)
    assert [t for t, _ in out] == ["?", "Hello"]
    out_single = _split_line_into_words("?", 0, 0, 10, 20)
    assert out_single == [("?", [0, 0, 10, 20])]


def test_extractor_merges_trailing_question_mark():
    words = [{"text": "Как дела ?", "bbox": [0, 10, 100, 30], "confidence": 0.9}]
    ext = OcrTextExtractor(engine=MockEngine(words))  # type: ignore[arg-type]
    page = ext.extract_image(_make_decoded(), page_index=0, language="en")
    assert [w.text for w in page.words] == ["Как", "дела?"]
    assert page.words[1].bbox.x + page.words[1].bbox.width == 100 + _TRAILING_PUNCT_PAD
    assert page.lines[0].text == "Как дела?"
