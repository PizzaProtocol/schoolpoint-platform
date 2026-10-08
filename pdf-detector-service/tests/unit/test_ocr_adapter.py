"""Phase 1 — OCR adapter stub.

Verifies interface exists and stub returns empty without dependency.
Native PyMuPDF text extraction is tried first; OCR is fallback.
"""
from app.detectors.ocr.adapter import StubOcrAdapter, OcrAdapter


def test_stub_implements_protocol():
    stub = StubOcrAdapter()
    assert isinstance(stub, OcrAdapter)
    assert stub.detect(b"%PDF-1.4 fake") == []


def test_stub_is_language_agnostic():
    # No hard-coded dictionaries, no English word checks
    stub = StubOcrAdapter()
    # Should work for any bytes, returns empty Phase 1
    assert stub.detect(b"") == []
