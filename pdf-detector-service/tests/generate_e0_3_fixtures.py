"""Generate compact, reproducible E0.3 control corpus fixtures.

Each fixture covers one of the five informal field types and includes
negative decoys where applicable. Ground truth is written next to every
PDF as ``<name>.expected.json`` in canonical PDF points (bottom-left
origin), matching the detector API coordinate system.

Run from ``pdf-detector-service``::

    .venv/bin/python tests/generate_e0_3_fixtures.py
"""
from __future__ import annotations

import json
import os
from typing import Any

import fitz

PAGE_W = 595.0
PAGE_H = 842.0


def _rect(x: float, y_top: float, w: float, h: float) -> dict[str, float]:
    """Top-left (x, y_top, w, h) -> canonical bottom-left PDF rect."""
    return {
        "x": round(x, 2),
        "y": round(PAGE_H - (y_top + h), 2),
        "width": round(w, 2),
        "height": round(h, 2),
    }


def _line_expected(x0: float, x1: float, y_top: float) -> dict[str, float]:
    """Expected field rect for a horizontal line at fitz y_top."""
    return {
        "x": round(x0, 2),
        "y": round(PAGE_H - y_top - 2.0, 2),
        "width": round(x1 - x0, 2),
        "height": 15.0,
    }


def _draw_line(page: fitz.Page, x0: float, y1_top: float, x1: float, width: float = 0.5) -> None:
    shape = page.new_shape()
    shape.draw_line(fitz.Point(x0, y1_top), fitz.Point(x1, y1_top))
    shape.finish(color=(0, 0, 0), width=width)
    shape.commit()


def _write_ground_truth(path: str, fixture: str, field_type: str, expected: list[dict[str, Any]], negatives: list[dict[str, Any]], notes: str = "") -> None:
    payload = {
        "fixture": fixture,
        "page_size": [PAGE_W, PAGE_H],
        "coordinate_space": "PDF_POINTS_BOTTOM_LEFT",
        "type": field_type,
        "notes": notes,
        "expected": expected,
        "negatives": negatives,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")


def generate_underlines(out_dir: str) -> None:
    """Type 1: text underscores and drawn graphic underlines."""
    doc = fitz.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    # Positive 1: text underscores in an inline prompt.
    page.insert_text(fitz.Point(70, 100), "Name: ______________", fontsize=12)
    # Positive 2: drawn underline answering line.
    page.insert_text(fitz.Point(70, 170), "Answer:", fontsize=12)
    _draw_line(page, 130, 174, 260)
    # Positive 3: short standalone graphic underline.
    _draw_line(page, 70, 250, 180)

    doc.save(os.path.join(out_dir, "e0_3_underlines.pdf"))
    doc.close()

    expected = [
        {
            "id": "u_text_1",
            "type": "UNDERLINE",
            "kind": "text_underscores",
            "page": 0,
            "rect": _rect(108, 88, 82, 18),
        },
        {
            "id": "u_graphic_1",
            "type": "UNDERLINE",
            "kind": "graphic_underline",
            "page": 0,
            "rect": _line_expected(130, 260, 174),
        },
        {
            "id": "u_graphic_2",
            "type": "UNDERLINE",
            "kind": "graphic_underline",
            "page": 0,
            "rect": _line_expected(70, 180, 250),
        },
    ]
    _write_ground_truth(
        os.path.join(out_dir, "e0_3_underlines.expected.json"),
        "e0_3_underlines.pdf",
        "UNDERLINE",
        expected,
        [],
        "Positive text underscores and solid graphic underlines.",
    )


def generate_long_lines(out_dir: str) -> None:
    """Type 2: long horizontal lines for inserting phrases + decorative negatives."""
    doc = fitz.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    # Positive 1: long phrase-insertion line with label above.
    page.insert_text(fitz.Point(70, 100), "Insert phrase:", fontsize=12)
    _draw_line(page, 70, 140, 350)
    # Positive 2: second long line in a separate block.
    page.insert_text(fitz.Point(70, 250), "Complete the sentence:", fontsize=11)
    _draw_line(page, 70, 290, 360)

    # Negative 1: decorative separator after a section heading.
    page.insert_text(fitz.Point(70, 430), "Section title", fontsize=16)
    _draw_line(page, 70, 445, 525)
    # Negative 2: decorative heading underline (short rule directly under heading).
    page.insert_text(fitz.Point(70, 560), "Chapter", fontsize=14)
    _draw_line(page, 70, 570, 210)

    doc.save(os.path.join(out_dir, "e0_3_long_lines.pdf"))
    doc.close()

    expected = [
        {
            "id": "ll_pos_1",
            "type": "LONG_LINE",
            "page": 0,
            "rect": _line_expected(70, 350, 140),
        },
        {
            "id": "ll_pos_2",
            "type": "LONG_LINE",
            "page": 0,
            "rect": _line_expected(70, 360, 290),
        },
    ]
    negatives = [
        {
            "id": "ll_neg_separator",
            "type": "LONG_LINE",
            "page": 0,
            "rect": _line_expected(70, 525, 445),
            "reason": "decorative separator",
        },
        {
            "id": "ll_neg_heading_underline",
            "type": "LONG_LINE",
            "page": 0,
            "rect": _line_expected(70, 210, 570),
            "reason": "heading underline",
        },
    ]
    _write_ground_truth(
        os.path.join(out_dir, "e0_3_long_lines.expected.json"),
        "e0_3_long_lines.pdf",
        "LONG_LINE",
        expected,
        negatives,
        "Positive long insertion lines; negative decorative separators/heading rules.",
    )


def _draw_table(page: fitz.Page, x0: float, y0: float, col_widths: list[float], row_height: float, rows: int) -> list[list[tuple[float, float, float, float]]]:
    """Draw a grid table; return cell rects in top-left coords."""
    total_w = sum(col_widths)
    xs = [x0]
    for w in col_widths:
        xs.append(xs[-1] + w)
    ys = [y0 + i * row_height for i in range(rows + 1)]

    shape = page.new_shape()
    for y in ys:
        shape.draw_line(fitz.Point(x0, y), fitz.Point(x0 + total_w, y))
    for x in xs:
        shape.draw_line(fitz.Point(x, y0), fitz.Point(x, ys[-1]))
    shape.finish(color=(0, 0, 0), width=0.6)
    shape.commit()

    cells: list[list[tuple[float, float, float, float]]] = []
    for r in range(rows):
        row_cells = []
        for c in range(len(col_widths)):
            row_cells.append((xs[c], ys[r], xs[c + 1], ys[r + 1]))
        cells.append(row_cells)
    return cells


def generate_table_cells(out_dir: str) -> None:
    """Type 3: empty table cells + filled table / decorative grid negatives."""
    doc = fitz.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    cols = [130.0, 130.0, 130.0]
    row_h = 42.0

    # Positive table: header + row with two empty cells.
    page.insert_text(fitz.Point(70, 80), "Fill in the table:", fontsize=12)
    cells = _draw_table(page, 70, 95, cols, row_h, 2)
    page.insert_text(fitz.Point(80, 122), "Capital", fontsize=11)
    page.insert_text(fitz.Point(210, 122), "Country", fontsize=11)
    page.insert_text(fitz.Point(340, 122), "Language", fontsize=11)
    page.insert_text(fitz.Point(80, 164), "Paris", fontsize=11)
    # (row 1, col 1) and (row 1, col 2) intentionally empty.

    # Negative 1: fully filled table.
    page.insert_text(fitz.Point(70, 300), "Completed table (negative):", fontsize=11)
    filled = _draw_table(page, 70, 315, cols, row_h, 2)
    labels = [["City", "Country", "Currency"], ["Berlin", "Germany", "EUR"]]
    for r in range(2):
        for c in range(3):
            cx0, cy0, _cx1, _cy1 = filled[r][c]
            page.insert_text(fitz.Point(cx0 + 8, cy0 + 25), labels[r][c], fontsize=10)

    # Negative 2: decorative grid with no answers.
    page.insert_text(fitz.Point(70, 500), "Decorative grid (negative):", fontsize=11)
    _draw_table(page, 70, 515, cols, row_h, 2)

    doc.save(os.path.join(out_dir, "e0_3_table_cells.pdf"))
    doc.close()

    def cell_rect(cell: tuple[float, float, float, float]) -> dict[str, float]:
        x0, y0, x1, y1 = cell
        # Inset from borders so a border line alone is not an empty-cell hit.
        inset = 4.0
        return _rect(x0 + inset, y0 + inset, (x1 - x0) - 2 * inset, (y1 - y0) - 2 * inset)

    expected = [
        {
            "id": "tc_empty_1",
            "type": "TABLE_CELL",
            "page": 0,
            "rect": cell_rect(cells[1][1]),
        },
        {
            "id": "tc_empty_2",
            "type": "TABLE_CELL",
            "page": 0,
            "rect": cell_rect(cells[1][2]),
        },
    ]
    negatives = [
        {
            "id": "tc_filled_table",
            "type": "TABLE_CELL",
            "page": 0,
            "rect": cell_rect(filled[0][0]),
            "reason": "fully filled table cells",
        },
        {
            "id": "tc_decorative_grid",
            "type": "TABLE_CELL",
            "page": 0,
            "rect": cell_rect(filled[0][0]),
            "reason": "decorative grid",
        },
    ]
    _write_ground_truth(
        os.path.join(out_dir, "e0_3_table_cells.expected.json"),
        "e0_3_table_cells.pdf",
        "TABLE_CELL",
        expected,
        negatives,
        "Two empty cells in a partially filled table; fully filled table and decorative grid are negatives.",
    )


def generate_brackets(out_dir: str) -> None:
    """Type 4: bracket blanks + ordinary brackets/parenthesized numbers negatives."""
    doc = fitz.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    # Positives: blank parentheses / square brackets.
    page.insert_text(fitz.Point(70, 100), "Answer: (        )", fontsize=12)
    page.insert_text(fitz.Point(70, 150), "Choice: [        ]", fontsize=12)

    # Negatives: ordinary parenthetical references / years / letters / citations.
    page.insert_text(fitz.Point(70, 230), "Look at the diagram (see fig. 1).", fontsize=12)
    page.insert_text(fitz.Point(70, 270), "The year (2026) is a leap year candidate.", fontsize=12)
    page.insert_text(fitz.Point(70, 310), "Choose variant (a) or (b).", fontsize=12)
    page.insert_text(fitz.Point(70, 350), "See source [1] for details.", fontsize=12)

    doc.save(os.path.join(out_dir, "e0_3_brackets.pdf"))
    doc.close()

    expected = [
        {
            "id": "br_pos_paren",
            "type": "BRACKET_BLANK",
            "kind": "parentheses",
            "page": 0,
            "rect": _rect(120, 88, 75, 18),
        },
        {
            "id": "br_pos_square",
            "type": "BRACKET_BLANK",
            "kind": "square_brackets",
            "page": 0,
            "rect": _rect(115, 138, 80, 18),
        },
    ]
    negatives = [
        {
            "id": "br_neg_text_ref",
            "type": "BRACKET_BLANK",
            "page": 0,
            "rect": _rect(180, 218, 120, 18),
            "reason": "(see fig. 1)",
        },
        {
            "id": "br_neg_year",
            "type": "BRACKET_BLANK",
            "page": 0,
            "rect": _rect(115, 258, 50, 18),
            "reason": "(2026)",
        },
        {
            "id": "br_neg_letter",
            "type": "BRACKET_BLANK",
            "page": 0,
            "rect": _rect(150, 298, 25, 18),
            "reason": "(a)/(b)",
        },
        {
            "id": "br_neg_citation",
            "type": "BRACKET_BLANK",
            "page": 0,
            "rect": _rect(145, 338, 25, 18),
            "reason": "[1]",
        },
    ]
    _write_ground_truth(
        os.path.join(out_dir, "e0_3_brackets.expected.json"),
        "e0_3_brackets.pdf",
        "BRACKET_BLANK",
        expected,
        negatives,
        "Blank ( )/[ ] positives; ordinary references, years, letters and citations are negatives.",
    )


def generate_insertion_points(out_dir: str) -> None:
    """Type 5: insertion point / text gaps + ordinary spaces/justification negatives."""
    doc = fitz.open()
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    # Positive 1: clear gap between two text spans (insertion point).
    page.insert_text(fitz.Point(70, 110), "The capital of", fontsize=12)
    page.insert_text(fitz.Point(205, 110), "is Paris.", fontsize=12)
    # Positive 2: another wide gap after a colon-like prompt.
    page.insert_text(fitz.Point(70, 170), "Function:", fontsize=12)
    page.insert_text(fitz.Point(210, 170), "returns the result.", fontsize=12)

    # Negative 1: ordinary text with normal spaces.
    page.insert_text(fitz.Point(70, 270), "This is a normal sentence with ordinary spaces.", fontsize=12)
    # Negative 2: justified-like stretched word spacing (uniform inter-word gaps).
    words = ["Justified", "paragraph", "text", "spread", "across", "the", "line"]
    page.insert_text(fitz.Point(70, 330), " ".join(words), fontsize=12)
    # Negative 3: ordinary wide inter-word spaces only.
    page.insert_text(fitz.Point(70, 400), "Normal  spacing  between  ordinary  words.", fontsize=12)

    doc.save(os.path.join(out_dir, "e0_3_insertion_points.pdf"))
    doc.close()

    expected = [
        {
            "id": "ip_pos_1",
            "type": "INSERTION_POINT",
            "page": 0,
            "rect": _rect(145, 98, 60, 18),
        },
        {
            "id": "ip_pos_2",
            "type": "INSERTION_POINT",
            "page": 0,
            "rect": _rect(132, 158, 78, 18),
        },
    ]
    negatives = [
        {
            "id": "ip_neg_normal_spaces",
            "type": "INSERTION_POINT",
            "page": 0,
            "rect": _rect(130, 258, 60, 18),
            "reason": "ordinary spaces",
        },
        {
            "id": "ip_neg_justified",
            "type": "INSERTION_POINT",
            "page": 0,
            "rect": _rect(160, 318, 60, 18),
            "reason": "justified word spacing",
        },
        {
            "id": "ip_neg_wide_spaces",
            "type": "INSERTION_POINT",
            "page": 0,
            "rect": _rect(135, 388, 60, 18),
            "reason": "ordinary wide inter-word spaces",
        },
    ]
    _write_ground_truth(
        os.path.join(out_dir, "e0_3_insertion_points.expected.json"),
        "e0_3_insertion_points.pdf",
        "INSERTION_POINT",
        expected,
        negatives,
        "Wide gaps between text spans are positives; ordinary/justified spaces are negatives.",
    )


def main() -> None:
    out_dir = os.path.join(os.path.dirname(__file__), "fixtures", "e0_3")
    os.makedirs(out_dir, exist_ok=True)
    generate_underlines(out_dir)
    generate_long_lines(out_dir)
    generate_table_cells(out_dir)
    generate_brackets(out_dir)
    generate_insertion_points(out_dir)
    print(f"E0.3 fixtures generated in {out_dir}")


if __name__ == "__main__":
    main()
