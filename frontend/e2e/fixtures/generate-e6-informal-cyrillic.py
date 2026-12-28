"""Generate the reproducible E6 flat-PDF fixture with Cyrillic and informal fields.

Run from repository root with pdf-detector-service venv:
  pdf-detector-service/.venv/bin/python frontend/e2e/fixtures/generate-e6-informal-cyrillic.py

The output `e6-informal-cyrillic.pdf` is a single A4 page with:
  - Cyrillic labels and a text underscore blank;
  - a long horizontal phrase-insertion line;
  - a partially filled 3x2 table with two empty cells;
  - blank `(    )` and `[    ]` brackets plus non-blank negative brackets;
  - an explicit insertion-point gap between same-row text runs;
  - decorative full-width separator / heading underline negatives.
No AcroForm widgets are created (flat PDF, 0 pre-existing fields).
"""
from __future__ import annotations

import os

import fitz

HERE = os.path.dirname(__file__)
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FONT_PATH = os.path.abspath(
    os.path.join(
        REPO_ROOT,
        "frontend",
        "src",
        "features",
        "pdf-form",
        "assets",
        "fonts",
        "PT-Sans-Regular.ttf",
    )
)
OUT_PATH = os.path.join(HERE, "e6-informal-cyrillic.pdf")

PAGE_W = 595.0
PAGE_H = 842.0


def _text(page: fitz.Page, x: float, y: float, text: str, size: float = 12.0) -> None:
    page.insert_text(
        fitz.Point(x, y),
        text,
        fontname="pts",
        fontfile=FONT_PATH,
        fontsize=size,
    )


def _line(page: fitz.Page, x0: float, y: float, x1: float, width: float = 0.6) -> None:
    shape = page.new_shape()
    shape.draw_line(fitz.Point(x0, y), fitz.Point(x1, y))
    shape.finish(color=(0, 0, 0), width=width)
    shape.commit()


def build() -> None:
    doc = fitz.open()
    try:
        page = doc.new_page(width=PAGE_W, height=PAGE_H)

        # 1. Cyrillic title + text underscores and graphic underline.
        _text(page, 60, 60, "Контрольная работа по географии", 16)
        _text(page, 60, 100, "Имя: ______________", 12)
        _text(page, 60, 150, "Ответ:", 12)
        _line(page, 115, 154, 245)
        _line(page, 60, 215, 170)

        # 2. Long horizontal line for phrase insertion.
        _text(page, 60, 280, "Вставьте пропущенную фразу:", 12)
        _line(page, 60, 320, 350)

        # 3. Partially filled table: header + one filled cell, two empty cells.
        _text(page, 60, 380, "Заполните таблицу:", 12)
        cols = [60.0, 190.0, 320.0, 450.0]
        rows = [395.0, 437.0, 479.0]
        shape = page.new_shape()
        for y in rows:
            shape.draw_line(fitz.Point(cols[0], y), fitz.Point(cols[-1], y))
        for x in cols:
            shape.draw_line(fitz.Point(x, rows[0]), fitz.Point(x, rows[-1]))
        shape.finish(color=(0, 0, 0), width=0.6)
        shape.commit()
        _text(page, 70, 420, "Город", 11)
        _text(page, 200, 420, "Страна", 11)
        _text(page, 330, 420, "Язык", 11)
        _text(page, 70, 462, "Париж", 11)

        # 4. Bracket blanks + negative bracket expressions.
        _text(page, 60, 530, "Ответ: (        )", 12)
        _text(page, 60, 565, "Выбор: [        ]", 12)
        _text(page, 60, 605, "Смотрите (рис. 1), (2026), (а) и [1].", 12)

        # 5. Explicit insertion point / text gap (Cyrillic).
        _text(page, 60, 660, "Столица", 12)
        _text(page, 195, 660, "это Париж.", 12)
        _text(page, 60, 700, "Функция:", 12)
        _text(page, 200, 700, "возвращает результат.", 12)
        _text(page, 60, 740, "Обычный текст с обычными пробелами без разрывов.", 12)

        # 6. Decorative negative: large heading + full-width separator.
        _text(page, 60, 780, "Раздел", 14)
        _line(page, 60, 792, 535)

        doc.save(OUT_PATH, garbage=4, deflate=True)
    finally:
        doc.close()
    print(f"Generated {OUT_PATH}")


if __name__ == "__main__":
    build()
