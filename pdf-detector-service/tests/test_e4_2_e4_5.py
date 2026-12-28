"""E4.2–E4.5 tests: TABLE_CELL, BRACKET_BLANK, INSERTION_POINT, LONG_LINE filter.

Covers each detector independently (positives + hard negatives), feature
flags, dedup/fusion non-duplication, and both PDF API endpoints.
"""
from __future__ import annotations

import os

import fitz
import pytest
from fastapi.testclient import TestClient

from app.detector.config import DetectorConfig
from app.detectors.bracket_blank_detector import BracketBlankDetector
from app.detectors.insertion_point_detector import InsertionPointDetector
from app.detectors.table_cell_detector import TableCellDetector
from app.main import app
from app.services.candidate_fusion import fuse_candidates
from app.services.detector_service import DetectorService, _deduplicate_fields

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")
E03_DIR = os.path.join(FIXTURES_DIR, "e0_3")
client = TestClient(app)


def _read(path: str) -> bytes:
    with open(path, "rb") as f:
        return f.read()


def _e03(name: str) -> bytes:
    return _read(os.path.join(E03_DIR, name))


def _overlap_ratio(a: dict, b: dict) -> float:
    ax, ay, aw, ah = a["x"], a["y"], a["width"], a["height"]
    bx, by, bw, bh = b["x"], b["y"], b["width"], b["height"]
    ix0, iy0 = max(ax, bx), max(ay, by)
    ix1, iy1 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
    min_area = min(aw * ah, bw * bh)
    return inter / min_area if min_area > 0 else 0.0


# ---------------------------------------------------------------------------
# E4.2 TABLE_CELL
# ---------------------------------------------------------------------------
class TestTableCellDetector:
    def test_detects_only_two_empty_cells_with_fill_evidence(self):
        pdf = _e03("e0_3_table_cells.pdf")
        cands = TableCellDetector().detect(pdf)
        assert len(cands) == 2
        expected = [
            {"x": 204.0, "y": 667.0, "width": 122.0, "height": 34.0},
            {"x": 334.0, "y": 667.0, "width": 122.0, "height": 34.0},
        ]
        for cand in cands:
            assert cand.candidateType == "TABLE_CELL"
            assert cand.sources == ["TABLE_CELL"]
            rect = cand.rect.model_dump()
            assert any(
                abs(rect[k] - exp[k]) <= 0.5
                for exp in expected
                for k in ("x", "y")
            )
            assert cand.baseline == {
                "x0": rect["x"],
                "x1": rect["x"] + rect["width"],
                "y": rect["y"],
            }
            # Canonical page bounds (A4).
            assert 0 <= rect["x"] and rect["x"] + rect["width"] <= 595.0
            assert 0 <= rect["y"] and rect["y"] + rect["height"] <= 842.0

    def test_decorative_grid_fixture_is_rejected(self):
        pdf = _read(os.path.join(FIXTURES_DIR, "table_grid_sample.pdf"))
        assert TableCellDetector().detect(pdf) == []

    def test_fully_filled_table_is_rejected(self):
        # The negative filled table lives at top-left y 315..399 in the fixture.
        pdf = _e03("e0_3_table_cells.pdf")
        cands = TableCellDetector().detect(pdf)
        for cand in cands:
            r = cand.rect
            top_left_y1 = 842.0 - r.y
            assert not (315.0 <= top_left_y1 <= 399.0), "filled table must yield no cells"

    def test_no_lines_fixture_is_empty(self):
        pdf = _read(os.path.join(FIXTURES_DIR, "no_lines.pdf"))
        assert TableCellDetector().detect(pdf) == []

    def test_feature_flag_disables_detector(self):
        cfg = DetectorConfig(table_cell_detection_enabled=False)
        assert TableCellDetector(cfg).detect(_e03("e0_3_table_cells.pdf")) == []


# ---------------------------------------------------------------------------
# E4.3 BRACKET_BLANK
# ---------------------------------------------------------------------------
class TestBracketBlankDetector:
    def test_detects_blank_parentheses_and_square_brackets_only(self):
        pdf = _e03("e0_3_brackets.pdf")
        cands = BracketBlankDetector().detect(pdf)
        assert len(cands) == 2
        kinds = {c.metadata["bracket_kind"] for c in cands}
        assert kinds == {"parentheses", "square_brackets"}
        for cand in cands:
            assert cand.candidateType == "BRACKET_BLANK"
            assert cand.sources == ["BRACKET_BLANK"]
            r = cand.rect
            assert r.width >= 20.0
            assert cand.baseline == {
                "x0": r.x,
                "x1": r.x + r.width,
                "y": r.y,
            }
            assert 0 <= r.y and r.y + r.height <= 842.0

    def test_rejects_non_blank_references_years_letters_citations(self):
        cands = BracketBlankDetector().detect(_e03("e0_3_brackets.pdf"))
        texts = [c.metadata.get("interior", "") for c in cands]
        assert all(not any(ch.isalnum() for ch in t) for t in texts)
        # Negative lines at y-top 217/257/297/337 → canonical y ~606/566/526/486.
        for c in cands:
            assert c.rect.y > 650.0

    def test_empty_brackets_and_no_lines_are_rejected(self):
        doc = fitz.open()
        try:
            page = doc.new_page(width=595, height=842)
            page.insert_text((70, 100), "Empty: () and []", fontsize=12)
            page.insert_text((70, 140), "Tiny: ( ) and [ ]", fontsize=12)
            pdf = doc.tobytes()
        finally:
            doc.close()
        assert BracketBlankDetector().detect(pdf) == []
        assert BracketBlankDetector().detect(
            _read(os.path.join(FIXTURES_DIR, "no_lines.pdf"))
        ) == []

    def test_feature_flag_disables_detector(self):
        cfg = DetectorConfig(bracket_blank_detection_enabled=False)
        assert BracketBlankDetector(cfg).detect(_e03("e0_3_brackets.pdf")) == []


# ---------------------------------------------------------------------------
# E4.4 INSERTION_POINT
# ---------------------------------------------------------------------------
class TestInsertionPointDetector:
    def test_detects_two_explicit_gaps_only(self):
        pdf = _e03("e0_3_insertion_points.pdf")
        cands = InsertionPointDetector().detect(pdf)
        assert len(cands) == 2
        pairs = {(c.metadata["prev_word"], c.metadata["next_word"]) for c in cands}
        assert ("of", "is") in pairs
        assert ("Function:", "returns") in pairs
        for cand in cands:
            assert cand.candidateType == "INSERTION_POINT"
            assert cand.sources == ["INSERTION_POINT"]
            r = cand.rect
            assert r.width >= 30.0
            assert cand.baseline == {
                "x0": r.x,
                "x1": r.x + r.width,
                "y": r.y,
            }
            assert 0 <= r.y and r.y + r.height <= 842.0

    def test_rejects_ordinary_and_justified_spaces(self):
        pdf = _e03("e0_3_insertion_points.pdf")
        cands = InsertionPointDetector().detect(pdf)
        # Normal/justified/double-space negative rows are significantly lower.
        for c in cands:
            assert c.rect.y > 600.0

    def test_justified_and_multicolumn_synthetic_negative(self):
        doc = fitz.open()
        try:
            page = doc.new_page(width=595, height=842)
            # Justified-like row: several uniformly wide gaps (>18pt).
            x = 70.0
            for word in ["Wide", "gaps", "across", "the", "line"]:
                page.insert_text((x, 100), word, fontsize=12)
                x += 55.0
            # Multi-column row: left and right columns separated by a gutter
            # crossing the page horizontal center.
            page.insert_text((70, 180), "Left column text", fontsize=12)
            page.insert_text((320, 180), "Right column text", fontsize=12)
            # Ordinary sentence with normal spaces.
            page.insert_text((70, 260), "Ordinary sentence with normal spaces only.", fontsize=12)
            pdf = doc.tobytes()
        finally:
            doc.close()
        assert InsertionPointDetector().detect(pdf) == []

    def test_no_lines_fixture_is_empty(self):
        assert InsertionPointDetector().detect(
            _read(os.path.join(FIXTURES_DIR, "no_lines.pdf"))
        ) == []

    def test_feature_flag_disables_detector(self):
        cfg = DetectorConfig(insertion_point_detection_enabled=False)
        assert InsertionPointDetector(cfg).detect(_e03("e0_3_insertion_points.pdf")) == []


# ---------------------------------------------------------------------------
# E4.5 LONG_LINE filter + recall preservation
# ---------------------------------------------------------------------------
class TestLongLinePrecisionAndRecall:
    def test_long_line_fixture_keeps_positives_drops_both_decorative_fps(self):
        fields, diag = DetectorService().detect_all(_e03("e0_3_long_lines.pdf"))
        assert len(fields) == 2
        assert diag["long_line_filtered"] == 2
        ys = sorted(f["rect"]["y"] for f in fields)
        assert ys[0] == pytest.approx(551.5, abs=1.0)
        assert ys[1] == pytest.approx(701.5, abs=1.0)

    @pytest.mark.parametrize(
        "fixture,expected_count",
        [
            ("simple_underline.pdf", 1),
            ("golden_10_fields.pdf", 10),
            ("exercise_realistic.pdf", 10),
        ],
    )
    def test_existing_fixture_recall_preserved(self, fixture: str, expected_count: int):
        pdf = _read(os.path.join(FIXTURES_DIR, fixture))
        fields, _ = DetectorService().detect_all(pdf)
        assert len(fields) == expected_count

    def test_filter_flag_can_be_disabled(self):
        cfg = DetectorConfig(long_line_decorative_filter_enabled=False)
        fields, _ = DetectorService(cfg).detect_all(_e03("e0_3_long_lines.pdf"))
        assert len(fields) == 4


# ---------------------------------------------------------------------------
# Dedup / Fusion non-duplication over existing detectors
# ---------------------------------------------------------------------------
class TestE4Deduplication:
    @staticmethod
    def _field(source: str, ctype: str, x: float, y: float, w: float, h: float) -> dict:
        return {
            "page": 0,
            "source": source,
            "type": "TEXT",
            "candidateType": ctype,
            "rect": {"x": x, "y": y, "width": w, "height": h},
            "confidence": 0.8,
        }

    def test_table_cell_does_not_duplicate_checkbox(self):
        checkbox = self._field("CHECKBOX", "CHECKBOX", 100, 100, 20, 20)
        table = self._field("TABLE_CELL", "TABLE_CELL", 90, 90, 50, 50)
        for payload in ([checkbox, table], [table, checkbox]):
            result = _deduplicate_fields(payload)
            assert len(result) == 1
            assert result[0]["source"] == "CHECKBOX"

    def test_table_cell_does_not_duplicate_inline_blank_line(self):
        line = self._field("OPENCV", "HORIZONTAL_LINE", 100, 110, 100, 15)
        table = self._field("TABLE_CELL", "TABLE_CELL", 90, 90, 130, 50)
        for payload in ([line, table], [table, line]):
            result = _deduplicate_fields(payload)
            assert len(result) == 1
            assert result[0]["source"] == "OPENCV"

    def test_fusion_suppresses_new_heuristic_over_existing_line(self):
        from app.detectors.base import PdfFieldCandidate
        from app.schemas.detection import PdfRect

        line = PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=100, y=110, width=100, height=15),
            candidateType="INLINE_BLANK",
            sources=["UNDERSCORE"],
            confidence=0.9,
        )
        table = PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=90, y=90, width=130, height=50),
            candidateType="TABLE_CELL",
            sources=["TABLE_CELL"],
            confidence=0.8,
        )
        fused = fuse_candidates([table, line], DetectorConfig())
        assert len(fused) == 1
        assert fused[0].candidateType == "INLINE_BLANK"


# ---------------------------------------------------------------------------
# API integration on both PDF endpoints
# ---------------------------------------------------------------------------
class TestE4ApiBothEndpoints:
    @pytest.mark.parametrize("path", ["/api/detect-fields", "/api/pdf/detect-fields"])
    @pytest.mark.parametrize(
        "fixture,expected_type,expected_count",
        [
            ("e0_3_table_cells.pdf", "TABLE_CELL", 2),
            ("e0_3_brackets.pdf", "BRACKET_BLANK", 2),
            ("e0_3_insertion_points.pdf", "INSERTION_POINT", 2),
        ],
    )
    def test_new_candidate_types_exposed_with_baseline(
        self, path: str, fixture: str, expected_type: str, expected_count: int
    ):
        pdf = _e03(fixture)
        response = client.post(
            path,
            files={"file": (fixture, pdf, "application/pdf")},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        typed = [f for f in body["fields"] if f.get("candidateType") == expected_type]
        assert len(typed) == expected_count, body["fields"]
        for f in typed:
            assert f.get("type") == "TEXT"
            assert isinstance(f.get("baseline"), dict)
            r = f["rect"]
            assert f["baseline"]["x0"] == r["x"]
            assert f["baseline"]["x1"] == pytest.approx(r["x"] + r["width"], abs=0.05)
            assert f["baseline"]["y"] == r["y"]

    @pytest.mark.parametrize("path", ["/api/detect-fields", "/api/pdf/detect-fields"])
    @pytest.mark.parametrize(
        "fixture",
        ["table_grid_sample.pdf", "no_lines.pdf"],
    )
    def test_negative_fixtures_produce_no_fields(self, path: str, fixture: str):
        pdf = _read(os.path.join(FIXTURES_DIR, fixture))
        response = client.post(
            path,
            files={"file": (fixture, pdf, "application/pdf")},
        )
        assert response.status_code == 200, response.text
        assert response.json()["fields"] == []
