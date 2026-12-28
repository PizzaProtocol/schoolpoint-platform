"""Core abstractions for the universal detection pipeline.

Phase 1 introduces the intermediate candidate model and the detector
interface. No detector creates a final PdfExerciseField directly —
all detectors produce PdfFieldCandidate, which is later fused,
deduplicated and validated.

Thresholds remain configurable via DetectorConfig and are validated
on the regression corpus, not frozen as final constants.
"""
from __future__ import annotations

from typing import Any, Protocol, runtime_checkable

from pydantic import BaseModel, Field

from app.schemas.detection import PdfRect


class PdfFieldCandidate(BaseModel):
    """Intermediate candidate produced by a single detector.

    This is NOT the final PdfExerciseField. Candidates are fused,
    deduplicated and validated before becoming a field.

    Attributes:
        pageIndex: Zero-based page index in canonical PDF coordinates.
        rect: Bounding box in canonical PDF points (bottom-left origin).
        candidateType: Generic type, e.g. HORIZONTAL_LINE, INLINE_BLANK,
            DOTTED, VECTOR, TEXT_CONTEXT. Kept as string to avoid
            over-engineered enums in Phase 1.
        sources: Provenance — which detector(s) produced this candidate.
            e.g. ["OPENCV"], ["VECTOR"], ["TEXT_CONTEXT"].
            Fusion later merges e.g. ["OPENCV","TEXT_CONTEXT"].
        confidence: Detector-local confidence in [0,1]. Fusion recomputes
            final confidence from provenance, not via 1-Π(1-c) in Phase 1.
        metadata: Arbitrary detector-specific payload (profile, clearance,
            has_t_junction, etc.) for diagnostics and future fusion.
    """

    pageIndex: int = Field(ge=0, description="Zero-based page index")
    rect: PdfRect = Field(description="Canonical PDF rect (bottom-left origin)")
    candidateType: str = Field(
        default="HORIZONTAL_LINE",
        description="Generic candidate type, not a document-specific enum",
    )
    sources: list[str] = Field(
        default_factory=list,
        description="Provenance — detector identifiers",
    )
    confidence: float = Field(
        ge=0.0, le=1.0, description="Detector confidence, 0..1"
    )
    metadata: dict[str, Any] = Field(
        default_factory=dict,
        description="Detector-specific diagnostics",
    )
    baseline: dict[str, float] | None = Field(
        default=None,
        description="Optional baseline/anchor {x0, x1, y} in canonical PDF points",
    )


@runtime_checkable
class FieldDetector(Protocol):
    """Detector interface for the universal pipeline.

    Every detector is independent, language-agnostic and
    coordinate-canonical. Implementations must return candidates
    in canonical PDF points (bottom-left origin) and never create
    a final PdfExerciseField directly.

    The pipeline order is:
        Detector → Candidate → Fusion → Dedup → Validation → Field
    """

    def detect(self, pdf_bytes: bytes) -> list[PdfFieldCandidate]:
        """Detect candidates from raw PDF bytes.

        Args:
            pdf_bytes: Raw PDF file content.

        Returns:
            List of PdfFieldCandidate in canonical coordinates.
            Empty list is valid (e.g. vector detector on scanned PDF).
        """
        ...
