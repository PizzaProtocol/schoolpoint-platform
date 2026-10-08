"""IMAGE-only detector abstraction.

Multiple candidate providers (OpenCV, ML, ...) implement ImageFieldDetector.
Every provider returns candidates in the SAME coordinate space:

    detection-page points, origin = bottom-left
    (identical convention to PdfFieldCandidate for PDF pages)

For IMAGE sources the engine later maps these to original image pixels
(top-left origin) via ImageDetectionEngine.map_fields_to_original.
Providers never build final API responses — fusion/dedup/mapping own that.

PDF pipeline must never import from this package.
"""
from __future__ import annotations

from typing import Protocol, runtime_checkable

from app.adapters.image_page import ImagePage
from app.detectors.base import PdfFieldCandidate

# IMAGE candidates reuse the project-compatible candidate model.
# candidateType for IMAGE ML classes: "CHECKBOX" | "TEXT_FIELD".
# sources carry provenance, e.g. ["OPENCV"] or ["ML"] (never mixed by providers;
# only the experimental fusion layer merges provenance).
ImageFieldCandidate = PdfFieldCandidate


@runtime_checkable
class ImageFieldDetector(Protocol):
    """Provider interface for IMAGE candidate detection.

    Implementations are independent and geometry-only: no filename,
    coordinate, color-specific or text-specific rules.
    """

    provider_id: str
    """Stable id used in diagnostics/fusion, e.g. "opencv" or "ml"."""

    def detect(self, page: ImagePage) -> list[ImageFieldCandidate]:
        """Detect candidates on a single detection page.

        Args:
            page: ImagePage with det-size grayscale (+ optional RGB color_det).

        Returns:
            Candidates in detection-page points (bottom-left origin).
            Empty list is valid (e.g. ML provider without a model file).
            Must never raise on malformed input — return [] instead.
        """
        ...
