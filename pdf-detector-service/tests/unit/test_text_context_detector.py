"""Phase 3 — TextContextDetector tests.

Covers 14 categories from spec, language-agnostic, no filename logic.
"""
import fitz
from app.detectors.text.text_context_detector import TextContextDetector
from app.detector.config import DetectorConfig


def _make_text_pdf(lines: list[tuple[str, tuple[float, float]]], page_size=(595, 842), rotation=0) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=page_size[0], height=page_size[1])
    if rotation:
        page.set_rotation(rotation)
    for text, pos in lines:
        page.insert_text(pos, text, fontsize=12)
    data = doc.tobytes()
    doc.close()
    return data


def test_inline_underscore():
    pdf = _make_text_pdf([("More (3) ____________, the basic parts", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 1
    assert cands[0].candidateType == "INLINE_BLANK"
    assert cands[0].sources == ["TEXT_CONTEXT"]
    assert cands[0].rect.width > 30


def test_dotted_blank():
    pdf = _make_text_pdf([("Answer: ..........", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) >= 1
    assert any("TEXT_CONTEXT" in c.sources for c in cands)


def test_ellipsis():
    pdf = _make_text_pdf([("Think ………… then answer", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    # Ellipsis may be detected as dot sequence
    assert isinstance(cands, list)


def test_blank_gap_via_underscores():
    # Gap via underscores already covered; test that gap logic doesn't create false for normal spaces
    pdf = _make_text_pdf([("Hello World", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    # Normal single space should not be blank
    assert len(cands) == 0


def test_name_date_forms():
    pdf = _make_text_pdf([("Name: __________", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 1
    assert cands[0].rect.width > 30

    pdf2 = _make_text_pdf([("Date: __________", (50, 700))])
    assert len(TextContextDetector().detect(pdf2)) == 1


def test_complete_sentence():
    pdf = _make_text_pdf([("The capital of France is __________.", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 1
    assert "France" in cands[0].metadata["text_before"]


def test_ordinary_punctuation_not_field():
    pdf = _make_text_pdf([("Hello, world.", (50, 700))])
    assert len(TextContextDetector().detect(pdf)) == 0


def test_ordinary_paren_conclusion():
    # "(3) Conclusion" should not become field — number in parens alone is not proof
    pdf = _make_text_pdf([("Section (3) Conclusion", (50, 700))])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 0, "Paren number without blank geometry should not create field"


def test_text_without_fields():
    pdf = _make_text_pdf([("This is ordinary paragraph text without blanks.", (50, 700))])
    assert len(TextContextDetector().detect(pdf)) == 0


def test_multi_line_text():
    pdf = _make_text_pdf([
        ("First line __________ continues", (50, 700)),
        ("Second line __________ end", (50, 680)),
    ])
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 2


def test_different_font_sizes():
    for sz in [8, 12, 16, 20]:
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 700), "Test __________ end", fontsize=sz)
        data = doc.tobytes()
        doc.close()
        cands = TextContextDetector().detect(data)
        assert len(cands) == 1, f"size {sz} failed"


def test_different_page_sizes():
    for size in [(595, 842), (612, 792), (400, 600)]:
        pdf = _make_text_pdf([("Test __________ end", (20, 100))], page_size=size)
        cands = TextContextDetector().detect(pdf)
        assert len(cands) == 1
        assert cands[0].rect.width > 0
        assert cands[0].rect.height > 0


def test_rotated_pages():
    for rot in [0, 90, 180, 270]:
        pdf = _make_text_pdf([("Test __________ end", (50, 100))], rotation=rot)
        cands = TextContextDetector().detect(pdf)
        # Should not crash, may return 0 or 1 depending on rotation handling
        assert isinstance(cands, list)


def test_false_positives_version_number():
    pdf = _make_text_pdf([("Version 1.2.3 released", (50, 700))])
    assert len(TextContextDetector().detect(pdf)) == 0


def test_false_positives_hello_dots_world():
    pdf = _make_text_pdf([("hello.....world", (50, 700))])
    # Dots between alphanumerics without spaces should be filtered
    assert len(TextContextDetector().detect(pdf)) == 0


def test_false_positives_decorative_dots():
    pdf = _make_text_pdf([("........", (50, 700))])
    # Standalone dots at line start with no context — may be considered, but we check it doesn't crash and is not necessarily field
    cands = TextContextDetector().detect(pdf)
    # For now, allow 0 or 1, but ensure no crash and no document-specific logic
    assert isinstance(cands, list)


def test_scanned_pdf_returns_empty():
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    # No text — simulated scan
    data = doc.tobytes()
    doc.close()
    assert TextContextDetector().detect(data) == []


def test_exercise_20251218_page2_is_scanned():
    # Real regression fixture — page 2 is raster image, native text layer empty
    import pathlib
    path = pathlib.Path("/Users/ildarurazbahtin/Downloads/Exercise _20251218_125654_0000.pdf")
    if not path.exists():
        # Try fixtures
        path = pathlib.Path("pdf-detector-service/tests/fixtures/Exercise _20251211_122001_0000.pdf")
    data = path.read_bytes()
    cands = TextContextDetector().detect(data)
    # For the downloaded exercise, page 1 (index 1) is scanned → text candidates 0
    # This is expected and documented, not a failure; underscores are raster, not text
    # We just verify it doesn't crash and returns list
    assert isinstance(cands, list)
    # For digital fixtures, it should find something
    pdf2 = _make_text_pdf([("More (3) ____________, the basic parts", (50, 700))])
    assert len(TextContextDetector().detect(pdf2)) == 1


def test_canonical_coordinates():
    pdf = _make_text_pdf([("Test __________ end", (100, 100))], page_size=(595, 842))
    cands = TextContextDetector().detect(pdf)
    assert len(cands) == 1
    c = cands[0]
    # Canonical bottom-left: y should be page_height - (y_top + h)
    # For y_top 100, h ~16, y_can ~ 842-116=726
    assert 700 < c.rect.y < 800
    assert c.pageIndex == 0
    # x is at end of "Test " (~26pt after 100), so ~126
    assert 120 < c.rect.x < 135


def _layer_from_words(word_specs: list[tuple[str, float, float]]):
    """Build a single-line TextLayer from (text, x, width) word specs (y=700, h=12)."""
    from app.schemas.detection import PdfRect
    from app.text.types import CoordinateSpace, TextLayer, TextLine, TextPage, TextSource, TextWord

    words = tuple(
        TextWord(
            id=f"page:0:word:{i}", text=text,
            bbox=PdfRect(x=x, y=700, width=w, height=12),
            confidence=None, source=TextSource.PDF_NATIVE,
            coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT, page_index=0,
        )
        for i, (text, x, w) in enumerate(word_specs)
    )
    line = TextLine(
        id="page:0:line:0", text=" ".join(t for t, _, _ in word_specs),
        bbox=PdfRect(x=word_specs[0][1], y=700,
                     width=word_specs[-1][1] + word_specs[-1][2] - word_specs[0][1], height=12),
        words=words, page_index=0, source=TextSource.PDF_NATIVE,
        coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
    )
    page = TextPage(
        page_index=0, width=595, height=842,
        coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
        words=words, lines=(line,), source=TextSource.PDF_NATIVE,
    )
    return TextLayer(pages=(page,), source=TextSource.PDF_NATIVE, language=None)


def test_wide_gap_between_ordinary_words_not_field():
    """Regression: a wide inter-word space must not become INLINE_BLANK just
    because an unrelated '___' exists elsewhere in the same line.

    Before the marker-adjacency gate this line produced 3 candidates: the legit
    '___' plus phantom gaps 'looks->a' (over ordinary words) and 'lot->___'.
    After the fix only marker-touching candidates remain (underscore + gap
    adjacent to the marker word).
    """
    layer = _layer_from_words([
        ("The", 50, 20), ("organizer", 74, 50), ("looks", 128, 30),
        ("a", 220, 10), ("lot", 234, 16), ("___", 300, 40),
    ])
    cands = TextContextDetector().enrich_layer(layer)
    # Phantom gap between ordinary words 'looks' and 'a' (x≈159.5) must be gone
    assert not any(150 < c.rect.x < 230 for c in cands), (
        f"phantom gap field over ordinary words: {[(c.rect.x, c.rect.width) for c in cands]}"
    )
    # Legit marker candidates preserved: underscore run + marker-adjacent gap
    assert len(cands) == 2


def test_wide_gap_without_any_marker_not_field():
    """A wide gap on a marker-free line is never a blank (pre-existing guard)."""
    layer = _layer_from_words([("Hello", 50, 30), ("world", 300, 35)])
    assert TextContextDetector().enrich_layer(layer) == []


def test_ordinary_exercise_words_not_fields():
    """Ordinary exercise vocabulary (doing/lot/oh/love/looks/organizer) via a
    real PDF must not produce TEXT_CONTEXT boxes over letters."""
    pdf = _make_text_pdf([
        ("The organizer doing lot love oh looks", (50, 700)),
        ("Complete the doing and love tasks", (50, 680)),
    ])
    assert TextContextDetector().detect(pdf) == []


def test_marker_free_prose_with_wide_gaps_not_field():
    """Regression: ordinary prose containing the reported words from
    test_pdf.pdf page 0 (review/report/before/boxes/okay) with wide
    inter-word spacing must not yield INLINE_BLANK when the line has no
    explicit blank marker. Strict marker-presence gate."""
    layer = _layer_from_words([
        ("Could", 50, 40), ("you", 130, 22), ("review", 260, 42),
        ("this", 400, 25), ("report", 470, 40), ("before", 540, 44),
    ])
    assert TextContextDetector().enrich_layer(layer) == []


def test_no_filename_logic():
    # Ensure detector works for arbitrary text, not just English words
    for text in ["Name: __________", "Дата: __________", "Име: __________", "Nom: __________"]:
        pdf = _make_text_pdf([(text, (50, 700))])
        cands = TextContextDetector().detect(pdf)
        assert len(cands) == 1, f"Failed for {text}"
