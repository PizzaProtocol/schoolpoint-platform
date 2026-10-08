"""OpenCV detector adapter — Phase 1.

Wraps the existing PdfBlankDetector without rewriting it. The existing
detector remains the useful raster layer; this adapter only exposes it
through the universal FieldDetector interface and converts the result
to PdfFieldCandidate in canonical PDF coordinates.

Thresholds stay configurable via DetectorConfig and are validated on
the regression corpus, not frozen.
"""
from __future__ import annotations

from app.detector.blank_detector import PdfBlankDetector
from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect


class OpenCvFieldDetector:
    """Adapter for the existing OpenCV pipeline.

    Implements FieldDetector. Delegates to PdfBlankDetector and maps
    DetectedField → PdfFieldCandidate. No document-specific logic,
    no page-specific branches, no field-index checks.
    """

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()
        self._inner = PdfBlankDetector(self._cfg)

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        """Detect candidates via the existing OpenCV detector.

        Returns:
            List of PdfFieldCandidate in canonical PDF points.
            Empty list is valid.
        """
        fields, diagnostics = self._inner.detect(pdf_bytes)
        # Build a map from (page, rect) to candidate profile for metadata
        # diagnostics.candidates is parallel to the internal candidate set,
        # but fields are the filtered subset. We attach profile when we can
        # find a matching candidate by page and approximate rect.
        candidates_by_page: dict[int, list] = {}
        for c in diagnostics.candidates:
            candidates_by_page.setdefault(c.page, []).append(c)

        result: list[PdfFieldCandidate] = []
        for f in fields:
            # Find best matching candidate for metadata (by page and rect proximity)
            profile = "HORIZONTAL_LINE"
            metadata: dict = {}
            for cand in candidates_by_page.get(f.page, []):
                if abs(cand.rect.x - f.rect.x) < 1.0 and abs(cand.rect.y - f.rect.y) < 2.0:
                    profile = cand.profile
                    metadata = {
                        "profile": cand.profile,
                        "score": cand.score,
                        "length_score": cand.length_score,
                        "space_score": cand.space_score,
                        "isolation_score": cand.isolation_score,
                        "has_t_junction": cand.has_t_junction,
                        "parallel_neighbors_count": cand.parallel_neighbors_count,
                        "clearance_pt": cand.clearance_pt,
                    }
                    break

            candidate_type = {
                "STANDALONE": "HORIZONTAL_LINE",
                "INLINE_CLOZE": "INLINE_BLANK",
                "CSS_BORDER": "INLINE_BLANK",
                "GAP_RECOVERY": "INLINE_BLANK",
            }.get(profile, "HORIZONTAL_LINE")

            result.append(
                PdfFieldCandidate(
                    pageIndex=f.page,
                    rect=PdfRect(
                        x=f.rect.x,
                        y=f.rect.y,
                        width=f.rect.width,
                        height=f.rect.height,
                    ),
                    candidateType=candidate_type,
                    sources=["OPENCV"],
                    confidence=float(f.confidence),
                    metadata=metadata,
                )
            )
        return result
