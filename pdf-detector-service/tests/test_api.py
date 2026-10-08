from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.main import app

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")

client = TestClient(app)


@pytest.fixture
def simple_underline_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "simple_underline.pdf")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture
def multi_line_pdf() -> bytes:
    path = os.path.join(FIXTURES_DIR, "multi_line.pdf")
    with open(path, "rb") as f:
        return f.read()


class TestHealthEndpoint:
    def test_health(self):
        response = client.get("/api/pdf/health")
        assert response.status_code == 200
        assert response.json()["status"] == "ok"


class TestDetectFieldsEndpoint:
    def test_returns_200_for_valid_pdf(self, simple_underline_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", simple_underline_pdf, "application/pdf")},
        )
        assert response.status_code == 200

    def test_response_has_fields_and_diagnostics(self, simple_underline_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", simple_underline_pdf, "application/pdf")},
        )
        data = response.json()
        assert "fields" in data
        assert "diagnostics" in data
        assert isinstance(data["fields"], list)
        assert isinstance(data["diagnostics"], dict)

    def test_field_shape_matches_contract(self, simple_underline_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", simple_underline_pdf, "application/pdf")},
        )
        data = response.json()

        if len(data["fields"]) > 0:
            field = data["fields"][0]
            assert "page" in field
            assert "rect" in field
            assert "confidence" in field

            rect = field["rect"]
            assert "x" in rect
            assert "y" in rect
            assert "width" in rect
            assert "height" in rect

    def test_multi_line_has_multiple_fields(self, multi_line_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", multi_line_pdf, "application/pdf")},
        )
        data = response.json()
        assert len(data["fields"]) >= 1

    def test_diagnostics_has_required_fields(self, multi_line_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", multi_line_pdf, "application/pdf")},
        )
        diag = response.json()["diagnostics"]
        assert "total_candidates" in diag
        assert "candidates" in diag
        assert "processing_time_ms" in diag
        assert diag["processing_time_ms"] > 0

    def test_returns_422_for_missing_file(self):
        response = client.post("/api/pdf/detect-fields")
        assert response.status_code == 422

    def test_returns_415_for_non_pdf(self):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.txt", b"not a pdf", "text/plain")},
        )
        assert response.status_code == 415
        assert response.json()["detail"]["code"] == "UNSUPPORTED_MEDIA_TYPE"

    def test_diagnostics_has_enhanced_fields(self, simple_underline_pdf: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("test.pdf", simple_underline_pdf, "application/pdf")},
        )
        diag = response.json()["diagnostics"]
        assert "total_candidates" in diag
        assert "underscore_candidates" in diag
        assert "opencv_candidates" in diag
        assert "dotted_candidates" in diag
        assert "anchor_candidates" in diag
        assert "text_fields" in diag
        assert "processing_time_ms" in diag
        assert diag["processing_time_ms"] > 0


@pytest.fixture(scope="module")
def underscore_pdf_bytes() -> bytes:
    path = os.path.join(FIXTURES_DIR, "Exercise_20260205_114206_0000.pdf")
    if not os.path.exists(path):
        pytest.skip("Exercise_20260205_114206_0000.pdf not found")
    with open(path, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def dotted_pdf_bytes() -> bytes:
    path = os.path.join(FIXTURES_DIR, "Exercise _20251204_112116_0000.pdf")
    if not os.path.exists(path):
        pytest.skip("Exercise _20251204_112116_0000.pdf not found")
    with open(path, "rb") as f:
        return f.read()


class TestUnderscoreFixtureEndpoint:
    """Integration tests: underscore PDF through the full endpoint pipeline."""

    def test_returns_fields(self, underscore_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", underscore_pdf_bytes, "application/pdf")},
        )
        assert response.status_code == 200
        data = response.json()
        assert len(data["fields"]) > 0

    def test_all_fields_are_text(self, underscore_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", underscore_pdf_bytes, "application/pdf")},
        )
        fields = response.json()["fields"]
        for f in fields:
            assert f["rect"]["width"] > 0
            assert f["rect"]["height"] > 0
            assert 0.0 <= f["confidence"] <= 1.0

    def test_fields_have_valid_rects(self, underscore_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", underscore_pdf_bytes, "application/pdf")},
        )
        fields = response.json()["fields"]
        for f in fields:
            assert "page" in f
            assert "rect" in f
            rect = f["rect"]
            assert rect["x"] >= 0
            assert rect["y"] >= 0
            assert rect["width"] > 0
            assert rect["height"] > 0

    def test_diagnostics_breakdown(self, underscore_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", underscore_pdf_bytes, "application/pdf")},
        )
        diag = response.json()["diagnostics"]
        assert diag["underscore_candidates"] > 0
        assert diag["total_candidates"] > 0
        assert diag["text_fields"] > 0

    def test_multicoverage_pages(self, underscore_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", underscore_pdf_bytes, "application/pdf")},
        )
        fields = response.json()["fields"]
        pages = {f["page"] for f in fields}
        assert len(pages) >= 2, "underscore PDF should have fields on multiple pages"


class TestDottedFixtureEndpoint:
    """Regression tests: existing dotted fixture through the endpoint.

    Note: The endpoint uses underscore + vector + anchor detectors, NOT OpenCV/Dotted.
    Scanned PDFs like this fixture may return 0 fields through the endpoint.
    These tests verify the endpoint handles the PDF without errors.
    """

    def test_returns_200(self, dotted_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", dotted_pdf_bytes, "application/pdf")},
        )
        assert response.status_code == 200
        data = response.json()
        assert "fields" in data
        assert "diagnostics" in data

    def test_diagnostics_has_enhanced_keys(self, dotted_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", dotted_pdf_bytes, "application/pdf")},
        )
        diag = response.json()["diagnostics"]
        assert "underscore_candidates" in diag
        assert "opencv_candidates" in diag
        assert "dotted_candidates" in diag
        assert "anchor_candidates" in diag
        assert "text_fields" in diag
        assert "total_candidates" in diag
        assert "processing_time_ms" in diag
        assert diag["processing_time_ms"] > 0

    def test_fields_ready_for_frontend(self, dotted_pdf_bytes: bytes):
        response = client.post(
            "/api/pdf/detect-fields",
            files={"file": ("exercise.pdf", dotted_pdf_bytes, "application/pdf")},
        )
        fields = response.json()["fields"]
        for f in fields:
            assert {"page", "rect", "confidence"} <= set(f.keys())
            assert {"x", "y", "width", "height"} <= set(f["rect"].keys())
            assert 0.0 <= f["confidence"] <= 1.0
