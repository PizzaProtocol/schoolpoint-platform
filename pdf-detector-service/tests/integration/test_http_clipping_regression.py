"""Regression: HTTP /detect-fields must not drop valid detector fields via clipping."""
import os
from fastapi.testclient import TestClient
from app.main import app
from app.services.detector_service import DetectorService

client = TestClient(app)
FIXTURES = os.path.join(os.path.dirname(__file__), "..", "fixtures")

def _http_detect(pdf_path):
    with open(pdf_path, "rb") as f:
        resp = client.post("/api/pdf/detect-fields", files={"file": (os.path.basename(pdf_path), f, "application/pdf")})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return data["fields"], data["diagnostics"]

def _detector_direct(pdf_path):
    with open(pdf_path, "rb") as f:
        pdf = f.read()
    svc = DetectorService()
    fields, diag = svc.detect_all(pdf)
    return fields, diag

def test_http_equals_detector_20260205():
    pdf = os.path.join(FIXTURES, "Exercise_20260205_114206_0000.pdf")
    if not os.path.exists(pdf):
        import pytest; pytest.skip("missing fixture")
    det_fields, _ = _detector_direct(pdf)
    http_fields, _ = _http_detect(pdf)
    assert len(det_fields) == 51
    assert len(http_fields) == 51, f"HTTP clipping dropped fields: detector 51 vs http {len(http_fields)}"

def test_http_equals_detector_20251211():
    pdf = os.path.join(FIXTURES, "Exercise _20251211_122001_0000.pdf")
    if not os.path.exists(pdf):
        import pytest; pytest.skip("missing fixture")
    det_fields, _ = _detector_direct(pdf)
    http_fields, _ = _http_detect(pdf)
    assert len(det_fields) == 51
    assert len(http_fields) == 51, f"HTTP clipping dropped CSS_BORDER fields: detector 51 vs http {len(http_fields)}"

def test_http_equals_detector_20251204():
    pdf = os.path.join(FIXTURES, "Exercise _20251204_112116_0000.pdf")
    det_fields, _ = _detector_direct(pdf)
    http_fields, _ = _http_detect(pdf)
    assert len(det_fields) == 51
    assert len(http_fields) == 51
