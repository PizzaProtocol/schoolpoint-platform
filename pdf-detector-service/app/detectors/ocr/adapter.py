"""OCR adapter interface — stub for Phase 1.

Native PyMuPDF text extraction is tried first; OCR is only used when
the native layer is missing or insufficient. The adapter is
language-agnostic and configurable, no hard-coded dictionaries.

No OCR dependency is added in Phase 1 — this is an interface/stub
so the pipeline can be wired without pulling tesseract/easyocr.
"""
from __future__ import annotations

from typing import Protocol, runtime_checkable

from app.detectors.base import PdfFieldCandidate


@runtime_checkable
class OcrAdapter(Protocol):
    """Replaceable OCR adapter.

    Implementations must be configurable for language and must return
    candidates in canonical PDF coordinates. They must not be tied to a
    specific OCR library in the domain model.
    """

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        """Extract text-layer candidates via OCR.

        Args:
            pdf_bytes: Raw PDF bytes.

        Returns:
            List of candidates. Empty list is valid when OCR is
            unavailable or no text is found.
        """
        ...


class StubOcrAdapter:
    """Phase 1 stub — always returns empty, no dependency.

    This keeps the pipeline graceful: if native text extraction is
    sufficient, OCR is not needed. When native extraction later
    reports insufficient coverage, the pipeline can swap in a real
    adapter (pytesseract/easyocr) without changing the domain model.
    """

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:  # noqa: ARG002
        return []
