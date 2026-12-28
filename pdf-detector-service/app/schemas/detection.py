from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class PdfRect(BaseModel):
    x: float
    y: float
    width: float = Field(gt=0)
    height: float = Field(gt=0)


class FieldBaseline(BaseModel):
    """Canonical horizontal baseline/anchor of a field in bottom-left PDF points."""

    x0: float
    x1: float
    y: float


class DetectedField(BaseModel):
    page: int = Field(ge=0)
    rect: PdfRect
    confidence: float = Field(ge=0.0, le=1.0)
    type: str = Field(default="TEXT", description="Field type: TEXT or CHECKBOX")
    source: str = Field(default="OPENCV", description="Provenance detector source")
    candidateType: str | None = Field(
        default=None,
        description=(
            "Detector candidate type (e.g. UNDERLINE, LONG_LINE, TABLE_CELL, "
            "BRACKET_BLANK, INSERTION_POINT, CHECKBOX, INLINE_BLANK, UNKNOWN)"
        ),
    )
    baseline: FieldBaseline | None = Field(
        default=None,
        description="Optional baseline/anchor line in canonical bottom-left PDF points",
    )

    model_config = {"extra": "allow"}


class DetectedLine(BaseModel):
    """Raw horizontal line geometry discovered by a detector.

    Coordinates are canonical PDF points with a bottom-left origin.
    ``classifiedAsField`` tells whether this raw line corresponds to a field
    returned in ``DetectionResponse.fields``.
    """

    page: int = Field(ge=0)
    x0: float
    x1: float
    y: float
    thickness: float | None = Field(default=None)
    source: str = Field(default="UNKNOWN", description="Detector source (OPENCV/VECTOR/LINEBLANK)")
    classifiedAsField: bool = Field(default=False)

    model_config = {"extra": "allow"}


class CandidateInfo(BaseModel):
    page: int = Field(ge=0)
    rect: PdfRect
    score: float = Field(ge=0.0, le=1.0)
    length_score: float = Field(ge=0.0, le=1.0)
    space_score: float = Field(ge=0.0, le=1.0)
    isolation_score: float = Field(ge=0.0, le=1.0)
    has_t_junction: bool
    parallel_neighbors_count: int = Field(ge=0)
    clearance_pt: float = Field(ge=0.0)
    profile: Literal["STANDALONE", "INLINE_CLOZE", "GAP_RECOVERY", "CSS_BORDER", "INLINE_STRUCTURAL"]


class DetectionDiagnostics(BaseModel):
    total_candidates: int = Field(ge=0)
    candidates: list[CandidateInfo]
    processing_time_ms: float = Field(ge=0.0)
    underscore_candidates: int = Field(default=0, ge=0)
    opencv_candidates: int = Field(default=0, ge=0)
    dotted_candidates: int = Field(default=0, ge=0)
    anchor_candidates: int = Field(default=0, ge=0)
    dedup_removed: int = Field(default=0)
    text_fields: int = Field(default=0, ge=0)

    model_config = {"extra": "allow"}


class DetectionResponse(BaseModel):
    fields: list[DetectedField]
    diagnostics: DetectionDiagnostics
    lines: list[DetectedLine] = Field(default_factory=list)

    model_config = {"extra": "allow"}


class TextFieldRect(BaseModel):
    x: float
    y: float
    width: float
    height: float


class TextField(BaseModel):
    id: str
    page: int = Field(ge=0)
    type: str
    source: str
    rect: TextFieldRect
    text: str | None = None
    length: int | None = None
    left_context: str = ""
    right_context: str = ""


class CombinedDetectionResponse(BaseModel):
    """Response containing both OpenCV and text-underscore detection results."""

    fields: list[DetectedField]
    text_fields: list[TextField]
    diagnostics: DetectionDiagnostics


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
