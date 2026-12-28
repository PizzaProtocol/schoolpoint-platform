"""E4.1 — additive detection contract: candidateType, baseline, lines[]."""
from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.detection import (
    DetectedField,
    DetectedLine,
    DetectionDiagnostics,
    DetectionResponse,
    FieldBaseline,
    PdfRect,
)
from app.services.detector_service import DetectorService

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")
client = TestClient(app)


def _read_fixture(name: str) -> bytes:
    with open(os.path.join(FIXTURES_DIR, name), "rb") as f:
        return f.read()


def test_schema_new_fields_are_optional_and_default():
    field = DetectedField(
        page=0,
        rect=PdfRect(x=10, y=20, width=30, height=5),
        confidence=0.5,
    )
    assert field.candidateType is None
    assert field.baseline is None

    response = DetectionResponse(
        fields=[field],
        diagnostics=DetectionDiagnostics(
            total_candidates=0,
            candidates=[],
            processing_time_ms=1.0,
        ),
    )
    assert response.lines == []

    line = DetectedLine(page=0, x0=1, x1=100, y=50, source="VECTOR")
    assert line.thickness is None
    assert line.classifiedAsField is False

    baseline = FieldBaseline(x0=1, x1=100, y=50)
    assert baseline.x0 == 1 and baseline.x1 == 100 and baseline.y == 50


@pytest.mark.parametrize("path", ["/api/detect-fields", "/api/pdf/detect-fields"])
def test_existing_fixture_with_lines_exposes_contract_without_changing_fields(path: str):
    pdf = _read_fixture("simple_underline.pdf")
    response = client.post(
        path,
        files={"file": ("simple_underline.pdf", pdf, "application/pdf")},
    )
    assert response.status_code == 200, response.text
    body = response.json()

    fields = body["fields"]
    assert len(fields) >= 1
    field = fields[0]
    assert field.get("candidateType") in {
        "HORIZONTAL_LINE",
        "INLINE_BLANK",
        "VECTOR_LINE",
        "DOTTED",
        "CHECKBOX",
    }
    baseline = field.get("baseline")
    assert isinstance(baseline, dict)
    assert {"x0", "x1", "y"} <= set(baseline.keys())
    assert baseline["x1"] > baseline["x0"]
    # Canonical bottom-left PDF points for A4/letter page.
    assert 0 <= baseline["y"] <= 900
    assert 0 <= baseline["x0"] <= 600
    assert baseline["x1"] <= 600

    lines = body.get("lines")
    assert isinstance(lines, list) and len(lines) >= 1
    assert any(line.get("source") in {"OPENCV", "VECTOR", "LINEBLANK"} for line in lines)
    assert all({"page", "x0", "x1", "y", "source", "classifiedAsField"} <= set(line.keys()) for line in lines)
    assert any(line["classifiedAsField"] is True for line in lines)
    for line in lines:
        assert line["page"] == 0
        assert 0 <= line["x0"] < line["x1"] <= 600
        assert 0 <= line["y"] <= 900

    # Composition of fields[] must match the service pipeline (no filtering change).
    service_fields, _ = DetectorService().detect_all(pdf)
    assert len(fields) == len(service_fields)
    assert [
        (f.get("page"), f.get("type"), f.get("source"))
        for f in fields
    ] == [
        (f.get("page"), f.get("type"), f.get("source"))
        for f in service_fields
    ]


@pytest.mark.parametrize("path", ["/api/detect-fields", "/api/pdf/detect-fields"])
def test_no_lines_fixture_returns_empty_lines(path: str):
    pdf = _read_fixture("no_lines.pdf")
    response = client.post(
        path,
        files={"file": ("no_lines.pdf", pdf, "application/pdf")},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body.get("lines") == []
    assert body["fields"] == []


def test_checkbox_field_has_candidate_type_and_no_baseline():
    import fitz

    doc = fitz.open()
    try:
        page = doc.new_page(width=595, height=842)
        page.draw_rect(fitz.Rect(100, 100, 115, 115), color=(0, 0, 0), width=1.0)
        pdf = doc.tobytes()
    finally:
        doc.close()

    response = client.post(
        "/api/detect-fields",
        files={"file": ("checkbox.pdf", pdf, "application/pdf")},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    checkboxes = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
    assert checkboxes, body
    assert checkboxes[0]["candidateType"] == "CHECKBOX"
    assert checkboxes[0]["baseline"] is None
