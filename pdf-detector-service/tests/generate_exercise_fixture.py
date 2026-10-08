"""Generate a synthetic exercise PDF with underscore blanks for integration testing."""
from __future__ import annotations

import fitz


def create_exercise_underscore_pdf(path: str) -> None:
    """Create a 3-page PDF with underscore blanks matching golden counts.

    Page 0: 28 underscore groups
    Page 1: 11 underscore groups
    Page 2: 12 underscore groups
    Total: 51
    """
    doc = fitz.open()

    # Page 0: 28 groups
    page0 = doc.new_page(width=595, height=842)
    shape0 = page0.new_shape()
    counts = [28, 11, 12]

    for page_idx, count in enumerate(counts):
        page = doc.new_page(width=595, height=842) if page_idx > 0 else page0
        shape = shape0 if page_idx == 0 else page.new_shape()

        for i in range(count):
            y = 50 + (i % 20) * 35
            x = 50 if i < 20 else 300
            label = f"Q{page_idx + 1}.{i + 1}."
            page.insert_text(fitz.Point(x, y), label, fontsize=10)
            blank_x = x + len(label) * 5.5
            underscores = "__________"
            page.insert_text(fitz.Point(blank_x, y), underscores, fontsize=10)

        if page_idx > 0:
            shape.commit()

    shape0.commit()
    doc.save(path)
    doc.close()


if __name__ == "__main__":
    import os

    fixtures_dir = os.path.join(os.path.dirname(__file__), "fixtures")
    os.makedirs(fixtures_dir, exist_ok=True)
    create_exercise_underscore_pdf(
        os.path.join(fixtures_dir, "Exercise_20260205_114206_0000.pdf"),
    )
    print("Exercise fixture generated.")
