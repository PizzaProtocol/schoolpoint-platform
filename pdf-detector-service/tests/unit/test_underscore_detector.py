"""Unit tests for UnderscoreBlankDetector."""
from __future__ import annotations

import pytest

from app.detectors.models import BBox, DetectedBlank
from app.detectors.text.underscore_detector import UnderscoreBlankDetector


def _make_char(c: str, bbox: tuple[float, float, float, float]) -> dict:
    return {"c": c, "bbox": list(bbox)}


def _make_span(chars: list[dict]) -> dict:
    return {"chars": chars}


def _make_line(spans: list[dict]) -> dict:
    return {"spans": spans}


def _make_block(lines: list[dict], block_type: int = 0) -> dict:
    return {"type": block_type, "lines": lines}


def _make_page(blocks: list[dict]) -> dict:
    return {"blocks": blocks}


class TestUnderscoreBlankDetector:
    def setup_method(self) -> None:
        self.detector = UnderscoreBlankDetector(min_underscore_len=2)

    def test_single_blank_in_line(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("A", (10, 20, 20, 30)),
                        _make_char("n", (20, 20, 30, 30)),
                        _make_char("s", (30, 20, 40, 30)),
                        _make_char("w", (40, 20, 50, 30)),
                        _make_char("e", (50, 20, 60, 30)),
                        _make_char("r", (60, 20, 70, 30)),
                        _make_char(":", (70, 20, 80, 30)),
                        _make_char(" ", (80, 20, 90, 30)),
                        _make_char("_", (90, 20, 100, 30)),
                        _make_char("_", (100, 20, 110, 30)),
                        _make_char("_", (110, 20, 120, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        b = blanks[0]
        assert b.page == 0
        assert b.type == "TEXT_BLANK"
        assert b.source == "UNDERSCORE"
        assert b.text == "___"
        assert b.length == 3
        assert b.left_context == "Answer: "
        assert b.right_context == ""
        assert b.bbox.x == 90
        assert b.bbox.y == 20
        assert b.bbox.width == 30
        assert b.bbox.height == 10

    def test_multiple_blanks_in_line(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                        _make_char(" ", (30, 20, 40, 30)),
                        _make_char("x", (40, 20, 50, 30)),
                        _make_char(" ", (50, 20, 60, 30)),
                        _make_char("_", (60, 20, 70, 30)),
                        _make_char("_", (70, 20, 80, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 2
        assert blanks[0].left_context == ""
        assert blanks[0].right_context == " x __"
        assert blanks[1].left_context == "__ x "
        assert blanks[1].right_context == ""

    def test_blank_at_start_of_line(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                        _make_char("_", (30, 20, 40, 30)),
                        _make_char(" ", (40, 20, 50, 30)),
                        _make_char("t", (50, 20, 60, 30)),
                        _make_char("e", (60, 20, 70, 30)),
                        _make_char("x", (70, 20, 80, 30)),
                        _make_char("t", (80, 20, 90, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        assert blanks[0].left_context == ""
        assert blanks[0].right_context == " text"

    def test_blank_at_end_of_line(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("N", (10, 20, 20, 30)),
                        _make_char("a", (20, 20, 30, 30)),
                        _make_char("m", (30, 20, 40, 30)),
                        _make_char("e", (40, 20, 50, 30)),
                        _make_char(":", (50, 20, 60, 30)),
                        _make_char(" ", (60, 20, 70, 30)),
                        _make_char("_", (70, 20, 80, 30)),
                        _make_char("_", (80, 20, 90, 30)),
                        _make_char("_", (90, 20, 100, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        assert blanks[0].left_context == "Name: "
        assert blanks[0].right_context == ""

    def test_bbox_only_from_underscore_chars(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("A", (0, 0, 10, 20)),
                        _make_char("B", (10, 0, 20, 20)),
                        _make_char("_", (20, 5, 30, 15)),
                        _make_char("_", (30, 5, 40, 15)),
                        _make_char("C", (40, 0, 50, 20)),
                        _make_char("D", (50, 0, 60, 20)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        b = blanks[0].bbox
        assert b.x == 20
        assert b.y == 5
        assert b.width == 20
        assert b.height == 10

    def test_span_text_ignored_chars_used(self):
        """Edge case: span['text'] is empty but span['chars'] has valid data."""
        page = {
            "blocks": [{
                "type": 0,
                "lines": [{
                    "spans": [{
                        "text": "",
                        "chars": [
                            _make_char("H", (10, 20, 20, 30)),
                            _make_char("i", (20, 20, 30, 30)),
                            _make_char("_", (30, 20, 40, 30)),
                            _make_char("_", (40, 20, 50, 30)),
                        ],
                    }],
                }],
            }],
        }

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        assert blanks[0].text == "__"
        assert blanks[0].left_context == "Hi"

    def test_non_text_block_ignored(self):
        page = _make_page([
            _make_block([], block_type=1),
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1

    def test_single_underscore_not_detected(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("a", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                        _make_char("b", (30, 20, 40, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 0

    def test_empty_char_skipped(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("", (0, 0, 0, 0)),
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 1
        assert blanks[0].left_context == ""

    def test_multi_char_payload_iterated(self):
        """Multi-char payloads are iterated as individual characters (ligature support)."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("ab", (10, 20, 20, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 0

    def test_min_underscore_len_validation(self):
        with pytest.raises(ValueError, match="min_underscore_len must be >= 1"):
            UnderscoreBlankDetector(min_underscore_len=0)

    def test_custom_min_length(self):
        detector = UnderscoreBlankDetector(min_underscore_len=3)
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = detector.detect(page, 0)
        assert len(blanks) == 0

    def test_page_num_passed_through(self):
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 30, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 5)
        assert blanks[0].page == 5


class TestUnderscoreFalsePositives:
    """Ensure single/short underscores in normal text are NOT detected as fields."""

    def setup_method(self) -> None:
        self.detector = UnderscoreBlankDetector(min_underscore_len=2)

    def test_single_underscore_in_filename(self):
        """'file_name.pdf' should not produce a field."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("f", (10, 20, 18, 30)),
                        _make_char("i", (18, 20, 22, 30)),
                        _make_char("l", (22, 20, 26, 30)),
                        _make_char("e", (26, 20, 34, 30)),
                        _make_char("_", (34, 20, 42, 30)),
                        _make_char("n", (42, 20, 50, 30)),
                        _make_char("a", (50, 20, 58, 30)),
                        _make_char("m", (58, 20, 70, 30)),
                        _make_char("e", (70, 20, 78, 30)),
                        _make_char(".", (78, 20, 82, 30)),
                        _make_char("p", (82, 20, 90, 30)),
                        _make_char("d", (90, 20, 98, 30)),
                        _make_char("f", (98, 20, 104, 30)),
                    ]),
                ]),
            ]),
        ])
        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 0

    def test_single_underscore_in_variable_name(self):
        """'my_var' should not produce a field."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("m", (10, 20, 22, 30)),
                        _make_char("y", (22, 20, 30, 30)),
                        _make_char("_", (30, 20, 38, 30)),
                        _make_char("v", (38, 20, 46, 30)),
                        _make_char("a", (46, 20, 54, 30)),
                        _make_char("r", (54, 20, 62, 30)),
                    ]),
                ]),
            ]),
        ])
        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 0

    def test_underscore_as_subscript_notation(self):
        """'a_1' (subscript notation) should not produce a field."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("a", (10, 20, 20, 30)),
                        _make_char("_", (20, 20, 28, 30)),
                        _make_char("1", (28, 20, 36, 30)),
                    ]),
                ]),
            ]),
        ])
        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 0


class TestUnderscoreMultiFieldSameLine:
    """Multiple blank sequences on a single line produce separate fields."""

    def setup_method(self) -> None:
        self.detector = UnderscoreBlankDetector(min_underscore_len=2)

    def test_two_blanks_separated_by_text(self):
        """'Name: ______ Date: ______' → 2 fields."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("N", (10, 20, 20, 30)),
                        _make_char("a", (20, 20, 28, 30)),
                        _make_char("m", (28, 20, 40, 30)),
                        _make_char("e", (40, 20, 48, 30)),
                        _make_char(":", (48, 20, 54, 30)),
                        _make_char(" ", (54, 20, 60, 30)),
                        _make_char("_", (60, 20, 68, 30)),
                        _make_char("_", (68, 20, 76, 30)),
                        _make_char("_", (76, 20, 84, 30)),
                        _make_char("_", (84, 20, 92, 30)),
                        _make_char("_", (92, 20, 100, 30)),
                        _make_char("_", (100, 20, 108, 30)),
                        _make_char(" ", (108, 20, 114, 30)),
                        _make_char("D", (114, 20, 124, 30)),
                        _make_char("a", (124, 20, 132, 30)),
                        _make_char("t", (132, 20, 138, 30)),
                        _make_char("e", (138, 20, 146, 30)),
                        _make_char(":", (146, 20, 152, 30)),
                        _make_char(" ", (152, 20, 158, 30)),
                        _make_char("_", (158, 20, 166, 30)),
                        _make_char("_", (166, 20, 174, 30)),
                        _make_char("_", (174, 20, 182, 30)),
                        _make_char("_", (182, 20, 190, 30)),
                        _make_char("_", (190, 20, 198, 30)),
                        _make_char("_", (198, 20, 206, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 2
        assert blanks[0].text == "______"
        assert blanks[0].length == 6
        assert blanks[1].text == "______"
        assert blanks[1].length == 6
        assert blanks[0].bbox.x < blanks[1].bbox.x

    def test_three_blanks_on_one_line(self):
        """Three short blanks separated by text → 3 fields."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 18, 30)),
                        _make_char("_", (18, 20, 26, 30)),
                        _make_char("_", (26, 20, 34, 30)),
                        _make_char(" ", (34, 20, 42, 30)),
                        _make_char("x", (42, 20, 50, 30)),
                        _make_char(" ", (50, 20, 58, 30)),
                        _make_char("_", (58, 20, 66, 30)),
                        _make_char("_", (66, 20, 74, 30)),
                        _make_char("_", (74, 20, 82, 30)),
                        _make_char(" ", (82, 20, 90, 30)),
                        _make_char("y", (90, 20, 98, 30)),
                        _make_char(" ", (98, 20, 106, 30)),
                        _make_char("_", (106, 20, 114, 30)),
                        _make_char("_", (114, 20, 122, 30)),
                        _make_char("_", (122, 20, 130, 30)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 3


class TestUnderscoreMultiLine:
    """Underscore sequences on different lines produce separate fields."""

    def setup_method(self) -> None:
        self.detector = UnderscoreBlankDetector(min_underscore_len=2)

    def test_two_lines_two_fields(self):
        """Two blank sequences on different lines → 2 fields."""
        page = _make_page([
            _make_block([
                _make_line([
                    _make_span([
                        _make_char("_", (10, 20, 18, 30)),
                        _make_char("_", (18, 20, 26, 30)),
                        _make_char("_", (26, 20, 34, 30)),
                    ]),
                ]),
                _make_line([
                    _make_span([
                        _make_char("_", (10, 50, 18, 60)),
                        _make_char("_", (18, 50, 26, 60)),
                        _make_char("_", (26, 50, 34, 60)),
                    ]),
                ]),
            ]),
        ])

        blanks = self.detector.detect(page, 0)
        assert len(blanks) == 2
        assert blanks[0].page == 0
        assert blanks[1].page == 0
        assert blanks[0].bbox.y < blanks[1].bbox.y

