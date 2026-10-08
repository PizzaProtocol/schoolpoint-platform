"""Phase 4.3 — PdfNativeTextExtractor tests."""
import fitz
import pytest
from app.exceptions import InvalidPdfError
from app.text.coords import pdf_top_left_bbox_to_canonical
from app.text.pdf_native_extractor import PdfNativeTextExtractor
from app.text.types import CoordinateSpace, TextSource


def _extractor():
    return PdfNativeTextExtractor()


def _make_pdf_with_lines(lines: list[str], width=595, height=842) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=width, height=height)
    y = 100
    for line in lines:
        # Use insert_text for ascii; for cyrillic use htmlbox if needed
        if any(ord(c) > 127 for c in line):
            # use html to preserve unicode
            html = f'<div style=\"font-family: sans-serif; font-size:12px;\">{line}</div>'
            page.insert_htmlbox((50, y-12, 500, y+20), html)
        else:
            page.insert_text((50, y), line, fontsize=12)
        y += 20
    data = doc.tobytes()
    doc.close()
    return data


def test_single_page():
    pdf = _make_pdf_with_lines(["Hello world"])
    layer = _extractor().extract(pdf)
    assert len(layer.pages) == 1
    page = layer.pages[0]
    assert page.source == TextSource.PDF_NATIVE
    assert page.coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    assert len(page.words) >= 2
    assert len(page.lines) >= 1
    assert page.words[0].text == "Hello"
    assert page.words[1].text == "world"


def test_multiple_words():
    pdf = _make_pdf_with_lines(["Hello world SchoolPoint"])
    layer = _extractor().extract(pdf)
    texts = [w.text for w in layer.pages[0].words]
    assert "Hello" in texts
    assert "world" in texts
    assert "SchoolPoint" in texts
    assert len(texts) == 3


def test_multiple_lines():
    pdf = _make_pdf_with_lines(["Line one", "Line two", "Line three"])
    layer = _extractor().extract(pdf)
    assert len(layer.pages[0].lines) == 3
    assert layer.pages[0].lines[0].text.strip().startswith("Line one")
    assert layer.pages[0].lines[1].text.strip().startswith("Line two")
    assert layer.pages[0].lines[2].text.strip().startswith("Line three")


def test_multiple_pages():
    doc = fitz.open()
    for i in range(3):
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 100), f"Page {i+1} text", fontsize=12)
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    assert len(layer.pages) == 3
    assert [p.page_index for p in layer.pages] == [0, 1, 2]
    for i, p in enumerate(layer.pages):
        assert any(f"Page" in w.text or str(i+1) in w.text for w in p.words)


def test_empty_page():
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((50, 100), "Hello", fontsize=12)
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    assert len(layer.pages) == 2
    assert layer.pages[0].words == ()
    assert layer.pages[0].lines == ()
    assert len(layer.pages[1].words) >= 1


def test_scanned_page():
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(page.rect, pixmap=pix)
    except Exception:
        pass
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    assert len(layer.pages) == 1
    assert layer.pages[0].words == ()
    assert layer.pages[0].lines == ()


def test_russian():
    pdf = _make_pdf_with_lines(["Привет мир", "Школа Ученик"])
    layer = _extractor().extract(pdf)
    texts = " ".join(w.text for w in layer.pages[0].words)
    # Check cyrillic preserved (html method preserves)
    assert "Привет" in texts
    assert "мир" in texts
    assert "Школа" in texts


def test_mixed():
    pdf = _make_pdf_with_lines(["SchoolPoint — школа №1", "English + Русский + 123"])
    layer = _extractor().extract(pdf)
    texts = " ".join(w.text for w in layer.pages[0].words)
    assert "SchoolPoint" in texts
    assert "школа" in texts
    assert "English" in texts
    assert "Русский" in texts
    assert "123" in texts


def test_punctuation():
    pdf = _make_pdf_with_lines(["Hello, world!", "Test: 123."])
    layer = _extractor().extract(pdf)
    texts = [w.text for w in layer.pages[0].words]
    assert "Hello," in texts
    assert "world!" in texts
    assert "Test:" in texts
    assert "123." in texts


def test_coordinates():
    doc = fitz.open()
    page = doc.new_page(width=1000, height=800)
    page.insert_text((100, 200), "Hello", fontsize=12)
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    w = layer.pages[0].words[0]
    # Verify via utility: char bbox top-left -> canonical
    # We can't know exact bbox but can check invariants
    assert w.coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT
    assert 0 <= w.bbox.x <= 1000
    assert 0 <= w.bbox.y <= 800
    assert w.bbox.x + w.bbox.width <= 1000 + 0.5
    assert w.bbox.y + w.bbox.height <= 800 + 0.5
    # Check conversion is bottom-left: top-left y~187 => canonical y ~596, ensure not equal to top-left
    assert 500 < w.bbox.y < 700  # bottom-left should be high for top text


def test_page_boundary():
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((0, 10), "top", fontsize=12)
    page.insert_text((0, 830), "bottom", fontsize=12)
    page.insert_text((560, 400), "right", fontsize=8)
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    for w in layer.pages[0].words:
        assert -0.5 <= w.bbox.x <= 595 + 5
        assert -0.5 <= w.bbox.y <= 842 + 0.5
        assert w.bbox.x + w.bbox.width <= 595 + 5 + 1e-6


def test_deterministic_ids():
    pdf = _make_pdf_with_lines(["Hello world"])
    ext = _extractor()
    l1 = ext.extract(pdf)
    l2 = ext.extract(pdf)
    assert [w.id for w in l1.pages[0].words] == [w.id for w in l2.pages[0].words]
    assert [line.id for line in l1.pages[0].lines] == [line.id for line in l2.pages[0].lines]
    assert l1.pages[0].words[0].id == "page:0:word:0"


def test_empty_pdf():
    # Empty bytes is invalid
    with pytest.raises(InvalidPdfError):
        _extractor().extract(b"")
    # PDF with single empty page should return 1 page with no words (valid empty layer)
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    layer = _extractor().extract(data)
    assert len(layer.pages) == 1
    assert layer.pages[0].words == ()
    assert isinstance(layer.pages, tuple)


def test_invalid_pdf():
    with pytest.raises(InvalidPdfError):
        _extractor().extract(b"not a pdf")
    with pytest.raises(InvalidPdfError):
        _extractor().extract(b"")
    with pytest.raises(InvalidPdfError):
        _extractor().extract(b"\x00\x01\x02")


def test_diagnostics_and_heuristic():
    pdf = _make_pdf_with_lines(["Hello world", "Another line"])
    layer = _extractor().extract(pdf)
    diag = dict(layer.diagnostics)  # type: ignore
    assert diag["total_words"] == len(layer.pages[0].words)  # type: ignore
    assert diag["total_lines"] == len(layer.pages[0].lines)  # type: ignore
    assert diag["pages_with_text"] >= 1  # type: ignore
    assert diag["total_pages"] == 1  # type: ignore

    # scanned
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    pix = fitz.Pixmap(fitz.csRGB, fitz.Rect(0, 0, 10, 10), 0)
    try:
        page.insert_image(page.rect, pixmap=pix)
    except: pass
    data = doc.tobytes()
    doc.close()
    layer2 = _extractor().extract(data)
    diag2 = dict(layer2.diagnostics)  # type: ignore
    assert diag2["pages_with_text"] == 0  # type: ignore
    assert diag2["total_words"] == 0  # type: ignore

def test_unicode_not_normalized():
    pdf = _make_pdf_with_lines(["SchoolPoint 2026 — тест"])
    layer = _extractor().extract(pdf)
    texts = " ".join(w.text for w in layer.pages[0].words)
    # Ensure dash and numbers preserved
    assert "2026" in texts
    # Unicode dash preserved (either — or -)
    assert "—" in texts or "-" in texts

def test_word_not_empty_and_no_duplicate_ids():
    pdf = _make_pdf_with_lines(["Hello   world  test"])
    layer = _extractor().extract(pdf)
    ids = [w.id for w in layer.pages[0].words]
    assert len(ids) == len(set(ids))
    for w in layer.pages[0].words:
        assert w.text.strip() != ""
        assert w.bbox.width > 0 and w.bbox.height > 0
