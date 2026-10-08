"""Phase 2 — PdfVectorFieldDetector unit tests.

Covers: digital vector lines, scanned empty, page sizes, rotation,
multiple drawings, thin line, decorative rect, non-field geometry,
invalid geometry, coordinate conversion, provenance.
"""
import fitz
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.visual.pdf_vector_detector import PdfVectorFieldDetector
from app.services.detector_service import DetectorService


def _make_pdf_with_lines(lines: list[tuple[float, float, float, float, float]], page_size=(595, 842), rotation=0) -> bytes:
    """Create PDF with vector lines defined as (x0,y0,x1,y1,stroke_width) in top-left coords."""
    doc = fitz.open()
    page = doc.new_page(width=page_size[0], height=page_size[1])
    if rotation:
        page.set_rotation(rotation)
    shape = page.new_shape()
    for x0, y0, x1, y1, w in lines:
        shape.draw_line(fitz.Point(x0, y0), fitz.Point(x1, y1))
        # Use stroke width via finish
        shape.finish(color=(0, 0, 0), width=w, closePath=False)
        # Need new shape per line? fitz shape can handle multiple, but we finish each
        # For simplicity, commit and create new shape for next
        shape.commit()
        shape = page.new_shape()
    # Commit any remaining
    shape.commit()
    data = doc.tobytes()
    doc.close()
    return data


def _make_pdf_with_rects(rects: list[tuple[float, float, float, float]], page_size=(595, 842)) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=page_size[0], height=page_size[1])
    shape = page.new_shape()
    for x0, y0, x1, y1 in rects:
        shape.draw_rect(fitz.Rect(x0, y0, x1, y1))
        shape.finish(color=(0, 0, 0), fill_opacity=0, width=0.5, closePath=True)
    shape.commit()
    data = doc.tobytes()
    doc.close()
    return data


def _make_scanned_pdf(page_size=(595, 842)) -> bytes:
    """Scanned PDF — no vector drawings, only image (simulated by empty page)."""
    doc = fitz.open()
    doc.new_page(width=page_size[0], height=page_size[1])
    # No drawings added — represents scanned image PDF
    data = doc.tobytes()
    doc.close()
    return data


def test_vector_detector_finds_digital_line():
    pdf = _make_pdf_with_lines([(50, 500, 200, 500, 0.5)])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert len(cands) == 1
    c = cands[0]
    assert isinstance(c, PdfFieldCandidate)
    assert c.pageIndex == 0
    assert c.candidateType == "VECTOR_LINE"
    assert c.sources == ["VECTOR"]
    assert 0.0 <= c.confidence <= 1.0
    # Check canonical conversion: top-left y500 with h0.5 -> bottom-left y ~ 842-500.5
    # Allow tolerance
    assert 300 < c.rect.y < 400
    assert 140 < c.rect.width < 160


def test_vector_detector_empty_on_scanned_pdf():
    pdf = _make_scanned_pdf()
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    # Background rects are filtered, so empty is normal
    assert cands == []


def test_vector_detector_different_page_sizes():
    for size in [(595, 842), (612, 792), (400, 600)]:
        pdf = _make_pdf_with_lines([(20, 100, 150, 100, 0.5)], page_size=size)
        det = PdfVectorFieldDetector()
        cands = det.detect(pdf)
        assert len(cands) == 1
        assert cands[0].pageIndex == 0
        # Check that rect is within page bounds
        assert cands[0].rect.x >= 0
        assert cands[0].rect.y >= 0
        assert cands[0].rect.x + cands[0].rect.width <= size[0] + 0.5
        assert cands[0].rect.y + cands[0].rect.height <= size[1] + 0.5


def test_vector_detector_rotation():
    for rot in [0, 90, 180, 270]:
        pdf = _make_pdf_with_lines([(50, 100, 200, 100, 0.5)], rotation=rot)
        det = PdfVectorFieldDetector()
        cands = det.detect(pdf)
        # Should not crash; for 0 should find, for rotated may be 0 or 1 but must not raise
        assert isinstance(cands, list)
        for c in cands:
            assert 0 <= c.pageIndex < 1
            assert c.sources == ["VECTOR"]


def test_vector_detector_multiple_drawings():
    pdf = _make_pdf_with_lines([
        (50, 100, 200, 100, 0.5),
        (50, 200, 200, 200, 0.5),
        (50, 300, 200, 300, 0.5),
    ])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert len(cands) == 3
    for c in cands:
        assert c.pageIndex == 0


def test_vector_detector_thin_line():
    # Very thin line with small stroke width should still be detected
    pdf = _make_pdf_with_lines([(30, 400, 200, 400, 0.8)])
    cfg = DetectorConfig(vector_min_length_pt=30, vector_max_thickness_pt=4, vector_min_aspect_ratio=6)
    det = PdfVectorFieldDetector(cfg)
    cands = det.detect(pdf)
    assert len(cands) == 1
    assert cands[0].metadata["thickness"] <= 4.0


def test_vector_detector_decorative_rectangle_filtered():
    # Large rectangle covering most of page — decorative, should be filtered
    pdf = _make_pdf_with_rects([(0, 0, 595, 842)])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert cands == []


def test_vector_detector_non_field_geometry_filtered():
    # Diagonal line — aspect ~1, not horizontal, should be filtered
    pdf = _make_pdf_with_lines([(50, 50, 150, 150, 0.5)])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert cands == []


def test_vector_detector_invalid_geometry_handled():
    # Create a PDF and manually test with NaN-like? Instead test that detector handles empty/invalid gracefully
    det = PdfVectorFieldDetector()
    # Empty bytes should return [] not raise
    assert det.detect(b"") == []
    # Invalid PDF
    assert det.detect(b"not a pdf") == []


def test_vector_detector_coordinate_conversion():
    # Line at top-left y=100 should convert to bottom-left y = page_height - (100 + h)
    page_h = 842
    pdf = _make_pdf_with_lines([(100, 100, 200, 100, 1.0)])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert len(cands) == 1
    c = cands[0]
    # x should remain 100
    assert abs(c.rect.x - 100) < 1.0
    # y canonical = 842 - (100 + 1) = 741
    assert abs(c.rect.y - 741) < 2.0
    assert c.rect.width == 100
    assert c.rect.height == 1.0


def test_vector_detector_provenance():
    pdf = _make_pdf_with_lines([(10, 200, 100, 200, 0.5)])
    det = PdfVectorFieldDetector()
    cands = det.detect(pdf)
    assert len(cands) == 1
    m = cands[0].metadata
    assert "drawing_index" in m
    assert "primitive" in m
    assert "stroke_width" in m
    assert "length" in m
    assert "aspect_ratio" in m


def test_vector_detector_service_integration():
    pdf = _make_pdf_with_lines([(20, 300, 150, 300, 0.5)])
    svc = DetectorService()
    cands = svc.detect_vector_candidates(pdf)
    assert len(cands) == 1
    assert cands[0].sources == ["VECTOR"]
    # Ensure opencv and vector are independent (no fusion in Phase 2)
    opencv_cands = svc.detect_candidates(pdf)
    # OpenCV may or may not find the same line (raster vs vector), but both should be accessible independently
    assert isinstance(opencv_cands, list)


def test_vector_detector_no_document_specific_logic():
    # Ensure detector works for arbitrary pageIndex, not just page 2
    for page_idx in [0, 1, 2, 3]:
        doc = fitz.open()
        for i in range(page_idx + 1):
            page = doc.new_page(width=595, height=842)
            if i == page_idx:
                shape = page.new_shape()
                shape.draw_line(fitz.Point(30, 400), fitz.Point(200, 400))
                shape.finish(color=(0, 0, 0), width=0.5)
                shape.commit()
        data = doc.tobytes()
        doc.close()
        det = PdfVectorFieldDetector()
        cands = det.detect(data)
        # Should find exactly one candidate on the expected page
        assert any(c.pageIndex == page_idx for c in cands), f"page {page_idx} not found"
        # No filename/pageIndex hardcoded
        assert len([c for c in cands if c.pageIndex == page_idx]) == 1
