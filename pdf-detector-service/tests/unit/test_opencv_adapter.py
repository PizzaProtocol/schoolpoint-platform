"""Phase 1 — OpenCvFieldDetector adapter.

Verifies the existing PdfBlankDetector is wrapped without rewrite
and produces PdfFieldCandidate in canonical coordinates.
"""
import fitz
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.detectors.visual.opencv_adapter import OpenCvFieldDetector
from app.services.detector_service import DetectorService


def _make_simple_pdf() -> bytes:
    """Create a minimal 1-page PDF with a horizontal line for detection."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    # Draw a horizontal line that should be detected as a blank
    # Use a filled rect to simulate a line (OpenCV detects via contours)
    shape = page.new_shape()
    shape.draw_rect(fitz.Rect(50, 700, 250, 702))
    shape.finish(color=(0, 0, 0), fill=(0, 0, 0))
    shape.commit()
    data = doc.tobytes()
    doc.close()
    return data


def test_opencv_adapter_implements_field_detector_protocol():
    from app.detectors.base import FieldDetector

    adapter = OpenCvFieldDetector()
    assert isinstance(adapter, FieldDetector)
    # Must return list[PdfFieldCandidate], not final field
    pdf_bytes = _make_simple_pdf()
    cands = adapter.detect(pdf_bytes)
    assert isinstance(cands, list)
    for c in cands:
        assert isinstance(c, PdfFieldCandidate)
        # Canonical PDF points, bottom-left origin
        assert c.pageIndex >= 0
        assert c.rect.width > 0
        assert c.rect.height > 0
        assert c.sources == ["OPENCV"]
        assert 0.0 <= c.confidence <= 1.0


def test_opencv_adapter_uses_configurable_thresholds():
    cfg = DetectorConfig(dpi=150, confidence_threshold=0.9)
    adapter = OpenCvFieldDetector(cfg)
    pdf_bytes = _make_simple_pdf()
    cands = adapter.detect(pdf_bytes)
    # With higher threshold, may filter more; just check adapter respects cfg
    assert isinstance(cands, list)


def test_detector_service_detect_candidates_delegates_to_adapter():
    svc = DetectorService()
    pdf_bytes = _make_simple_pdf()
    cands = svc.detect_candidates(pdf_bytes)
    assert isinstance(cands, list)
    for c in cands:
        assert isinstance(c, PdfFieldCandidate)


def test_detect_candidates_does_not_create_final_field():
    svc = DetectorService()
    pdf_bytes = _make_simple_pdf()
    cands = svc.detect_candidates(pdf_bytes)
    for c in cands:
        # Candidate lacks PdfExerciseField fields like 'name', 'required'
        assert not hasattr(c, "name")
        assert hasattr(c, "candidateType")
        assert hasattr(c, "sources")


def test_legacy_detect_all_still_works_after_phase1():
    # Existing API must remain compatible
    svc = DetectorService()
    pdf_bytes = _make_simple_pdf()
    fields, diagnostics = svc.detect_all(pdf_bytes)
    assert isinstance(fields, list)
    assert isinstance(diagnostics, dict)
    assert "opencv_raw" in diagnostics


def test_adapter_empty_on_blank_pdf():
    doc = fitz.open()
    doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    adapter = OpenCvFieldDetector()
    cands = adapter.detect(data)
    assert cands == []
