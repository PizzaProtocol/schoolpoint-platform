"""Phase 1 — PdfFieldCandidate intermediate model.

Candidates are NOT final fields. They carry provenance and are later
fused/deduped/validated. Thresholds remain configurable via DetectorConfig.
"""
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect


def test_candidate_is_intermediate_not_final():
    cand = PdfFieldCandidate(
        pageIndex=1,
        rect=PdfRect(x=10, y=20, width=100, height=20),
        candidateType="HORIZONTAL_LINE",
        sources=["OPENCV"],
        confidence=0.85,
        metadata={"profile": "STANDALONE"},
    )
    assert cand.pageIndex == 1
    assert cand.rect.width == 100
    assert cand.sources == ["OPENCV"]
    assert cand.confidence == 0.85
    assert cand.metadata["profile"] == "STANDALONE"
    # Candidate ≠ final field: no PdfExerciseField type/required fields
    assert hasattr(cand, "candidateType")
    assert not hasattr(cand, "name")


def test_candidate_validation_rejects_invalid_rect():
    import pytest

    with pytest.raises(Exception):
        PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=0, y=0, width=0, height=20),  # width gt 0 fails
            candidateType="HORIZONTAL_LINE",
            sources=["OPENCV"],
            confidence=0.5,
        )


def test_candidate_sources_provenance():
    cand = PdfFieldCandidate(
        pageIndex=0,
        rect=PdfRect(x=5, y=5, width=50, height=10),
        candidateType="INLINE_BLANK",
        sources=["OPENCV", "TEXT_CONTEXT"],
        confidence=0.9,
        metadata={},
    )
    assert "OPENCV" in cand.sources
    assert "TEXT_CONTEXT" in cand.sources


def test_candidate_confidence_range():
    import pytest

    with pytest.raises(Exception):
        PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=0, y=0, width=10, height=10),
            candidateType="HORIZONTAL_LINE",
            sources=["OPENCV"],
            confidence=1.5,  # >1 fails
        )


def test_candidate_metadata_is_arbitrary():
    cand = PdfFieldCandidate(
        pageIndex=2,
        rect=PdfRect(x=1, y=2, width=30, height=10),
        candidateType="VECTOR",
        sources=["VECTOR"],
        confidence=0.7,
        metadata={"line_width_pt": 1.2, "text_before": "Name:"},
    )
    assert cand.metadata["text_before"] == "Name:"
