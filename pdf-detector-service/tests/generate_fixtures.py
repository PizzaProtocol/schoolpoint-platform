"""Generate test fixture PDFs for detector tests."""
from __future__ import annotations

import fitz


def create_simple_underline_pdf(path: str) -> None:
    """Create a PDF with a single underline line (should be detected).

    Line length is ~100pt (optimal for scoring with optimal=100, range=100).
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4

    shape = page.new_shape()
    shape.draw_line(fitz.Point(100, 500), fitz.Point(200, 500))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    page.insert_text(fitz.Point(100, 480), "Answer:", fontsize=12)

    doc.save(path)
    doc.close()


def create_multi_line_pdf(path: str) -> None:
    """Create a PDF with multiple underlines (exercise format).

    Lines are ~100pt (optimal for scoring with optimal=100, range=100).
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    page.insert_text(fitz.Point(50, 100), "Exercise 1", fontsize=14)
    page.insert_text(fitz.Point(50, 140), "1. What is 2+2?", fontsize=11)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(50, 160), fitz.Point(150, 160))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    page.insert_text(fitz.Point(50, 200), "2. What is the capital of France?", fontsize=11)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(50, 220), fitz.Point(150, 220))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    page.insert_text(fitz.Point(50, 260), "3. Define photosynthesis.", fontsize=11)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(50, 280), fitz.Point(150, 280))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    doc.save(path)
    doc.close()


def create_no_lines_pdf(path: str) -> None:
    """Create a PDF with only text, no underlines (nothing should be detected)."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    page.insert_text(fitz.Point(50, 100), "This is a text-only page.", fontsize=12)
    page.insert_text(fitz.Point(50, 140), "No underlines here.", fontsize=12)
    page.insert_text(fitz.Point(50, 180), "Just paragraphs of text.", fontsize=12)

    doc.save(path)
    doc.close()


def create_table_grid_pdf(path: str) -> None:
    """Create a PDF with a table grid (lines should NOT all be detected as fields)."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()

    for row in range(4):
        y = 100 + row * 80
        shape.draw_line(fitz.Point(50, y), fitz.Point(350, y))

    for col in range(4):
        x = 50 + col * 100
        shape.draw_line(fitz.Point(x, 100), fitz.Point(x, 340))

    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    doc.save(path)
    doc.close()


def create_golden_10_fields_pdf(path: str) -> None:
    """Create a PDF with exactly 10 underline fields for golden testing.

    Each line is ~100pt (optimal for scoring), with labels above.
    Lines are spaced far enough apart (70pt) and text is 30pt above each line
    to avoid clearance false negatives from nearby text.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()

    for i in range(10):
        y = 80 + i * 70
        page.insert_text(fitz.Point(50, y), f"Q{i+1}.", fontsize=11)
        shape.draw_line(fitz.Point(50, y + 35), fitz.Point(150, y + 35))
        shape.finish(color=(0, 0, 0), width=0.5)

    shape.commit()
    doc.save(path)
    doc.close()


def create_t_junction_left_pdf(path: str) -> None:
    """Create a PDF with horizontal line + vertical line at LEFT endpoint (T-junction).

    The vertical line crosses the left endpoint of the horizontal line.
    Should be detected as T-junction (has_t=True), reducing isolation score.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(100, 500), fitz.Point(200, 500))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.draw_line(fitz.Point(100, 480), fitz.Point(100, 520))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    doc.save(path)
    doc.close()


def create_t_junction_right_pdf(path: str) -> None:
    """Create a PDF with horizontal line + vertical line at RIGHT endpoint (T-junction).

    The vertical line crosses the right endpoint of the horizontal line.
    Should be detected as T-junction (has_t=True), reducing isolation score.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(100, 500), fitz.Point(200, 500))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.draw_line(fitz.Point(200, 480), fitz.Point(200, 520))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    doc.save(path)
    doc.close()


def create_cross_plus_pdf(path: str) -> None:
    """Create a PDF with a + cross intersection (NOT a T-junction).

    The vertical line crosses the horizontal line at its midpoint.
    Should NOT be detected as T-junction at endpoints.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()
    shape.draw_line(fitz.Point(100, 500), fitz.Point(300, 500))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.draw_line(fitz.Point(200, 480), fitz.Point(200, 520))
    shape.finish(color=(0, 0, 0), width=0.5)
    shape.commit()

    doc.save(path)
    doc.close()


def create_exercise_realistic_pdf(path: str) -> None:
    """Create a realistic exercise PDF for coordinate accuracy testing.

    Lines are drawn at known PDF coordinates for precise validation.
    Each underline is exactly 100pt long, starting at x=100.
    Text labels are placed 35pt above each line.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    shape = page.new_shape()

    line_positions = []
    for i in range(10):
        y_line = 100 + i * 70
        x_start = 100.0
        x_end = 200.0
        page.insert_text(fitz.Point(x_start, y_line - 35), f"Question {i+1}:", fontsize=11)
        shape.draw_line(fitz.Point(x_start, y_line), fitz.Point(x_end, y_line))
        shape.finish(color=(0, 0, 0), width=0.5)
        line_positions.append((x_start, y_line, x_end - x_start))

    shape.commit()
    doc.save(path)
    doc.close()

    return line_positions


def create_multi_page_benchmark_pdf(path: str, num_pages: int = 4) -> None:
    """Create a multi-page PDF for benchmark testing.

    Each page has 10 underlines, total 40 fields across 4 pages.
    """
    doc = fitz.open()

    for page_num in range(num_pages):
        page = doc.new_page(width=595, height=842)
        shape = page.new_shape()

        for i in range(10):
            y = 80 + i * 70
            page.insert_text(fitz.Point(50, y), f"P{page_num+1}.Q{i+1}.", fontsize=10)
            shape.draw_line(fitz.Point(50, y + 35), fitz.Point(150, y + 35))
            shape.finish(color=(0, 0, 0), width=0.5)

        shape.commit()

    doc.save(path)
    doc.close()


if __name__ == "__main__":
    import os

    fixtures_dir = os.path.join(os.path.dirname(__file__), "fixtures")
    os.makedirs(fixtures_dir, exist_ok=True)

    create_simple_underline_pdf(os.path.join(fixtures_dir, "simple_underline.pdf"))
    create_multi_line_pdf(os.path.join(fixtures_dir, "multi_line.pdf"))
    create_no_lines_pdf(os.path.join(fixtures_dir, "no_lines.pdf"))
    create_table_grid_pdf(os.path.join(fixtures_dir, "table_grid_sample.pdf"))
    create_golden_10_fields_pdf(os.path.join(fixtures_dir, "golden_10_fields.pdf"))
    create_t_junction_left_pdf(os.path.join(fixtures_dir, "t_junction_left.pdf"))
    create_t_junction_right_pdf(os.path.join(fixtures_dir, "t_junction_right.pdf"))
    create_cross_plus_pdf(os.path.join(fixtures_dir, "cross_plus.pdf"))
    create_exercise_realistic_pdf(os.path.join(fixtures_dir, "exercise_realistic.pdf"))
    create_multi_page_benchmark_pdf(os.path.join(fixtures_dir, "multi_page_benchmark.pdf"))

    print("Test fixtures generated.")
