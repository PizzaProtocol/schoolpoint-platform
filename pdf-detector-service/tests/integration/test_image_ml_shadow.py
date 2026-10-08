"""Shadow/enabled integration tests for the ML IMAGE provider.

Contract under test (Stage 1):
  - ML disabled  -> response is semantically equivalent to the pure OpenCV
    path (identical fields + identical pre-existing diagnostic keys; the
    additive `ml_shadow` diagnostics block is the only allowed delta).
  - ML shadow    -> ML runs for diagnostics only; final fields unchanged,
    overlap/ml-only/opencv-only are reported.
  - ML enabled   -> (experimental) ML candidates join the pool with provenance
    source="ML"; requires benchmark evidence before production use.
"""
from __future__ import annotations

import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.detectors.base import PdfFieldCandidate
from app.main import app
from app.schemas.detection import PdfRect

client = TestClient(app)


def _checkbox_png() -> bytes:
    img = np.ones((500, 500, 3), dtype=np.uint8) * 255
    cv2.rectangle(img, (80, 80), (124, 124), (0, 0, 0), 2)
    cv2.line(img, (80, 300), (400, 300), (0, 0, 0), 2)
    _, buf = cv2.imencode(".png", img)
    return buf.tobytes()


def _post(data: bytes):
    resp = client.post("/api/detect-fields", files={"file": ("t.png", data, "image/png")})
    assert resp.status_code == 200, resp.text
    return resp.json()


_TIMING_KEYS = {"processing_time_ms", "raster_time_ms", "photo_timings"}


def _strip_ml(diag: dict) -> dict:
    return {k: v for k, v in diag.items() if k != "ml_shadow" and k not in _TIMING_KEYS}


def test_disabled_equals_shadow_without_model(monkeypatch):
    data = _checkbox_png()
    monkeypatch.setenv("ML_FIELD_DETECTOR_ENABLED", "false")
    monkeypatch.setenv("ML_FIELD_DETECTOR_SHADOW", "false")
    disabled = _post(data)
    monkeypatch.setenv("ML_FIELD_DETECTOR_SHADOW", "true")
    shadow = _post(data)
    assert shadow["fields"] == disabled["fields"]
    assert _strip_ml(shadow["diagnostics"]) == _strip_ml(disabled["diagnostics"])
    assert shadow["diagnostics"]["ml_shadow"]["ml_available"] is False


def test_shadow_stub_does_not_change_fields(monkeypatch):
    from app.detectors.image import ml_provider as mp

    def fake_detect(self, page):
        c = PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=10.0, y=10.0, width=20.0, height=20.0),
            candidateType="CHECKBOX",
            sources=["ML"],
            confidence=0.9,
            metadata={"detector": "ml"},
        )
        return [c], {"ml_available": True, "ml_inference_ms": 1.0, "ml_error": None}

    monkeypatch.setattr(mp.MLImageFieldDetector, "detect_with_diagnostics", fake_detect)
    monkeypatch.setenv("ML_FIELD_DETECTOR_ENABLED", "false")
    monkeypatch.setenv("ML_FIELD_DETECTOR_SHADOW", "true")

    data = _checkbox_png()
    body = _post(data)
    ml = body["diagnostics"]["ml_shadow"]
    assert ml["ml_available"] is True
    assert ml["ml_candidates"] == 1 and ml["ml_checkbox"] == 1
    assert ml["ml_only"] == 1 and ml["overlap"] == 0  # disjoint stub box
    # Final fields carry no ML provenance in shadow mode.
    assert all(f.get("source") != "ML" for f in body["fields"])

    # Same stub, shadow off entirely -> fields identical to shadow run.
    monkeypatch.setenv("ML_FIELD_DETECTOR_SHADOW", "false")
    body2 = _post(data)
    assert body2["fields"] == body["fields"]


def test_enabled_stub_joins_pool_with_provenance(monkeypatch):
    from app.detectors.image import ml_provider as mp

    def fake_detect(self, page):
        c = PdfFieldCandidate(
            pageIndex=0,
            rect=PdfRect(x=10.0, y=10.0, width=20.0, height=20.0),
            candidateType="CHECKBOX",
            sources=["ML"],
            confidence=0.9,
            metadata={"detector": "ml"},
        )
        return [c], {"ml_available": True, "ml_inference_ms": 1.0, "ml_error": None}

    monkeypatch.setattr(mp.MLImageFieldDetector, "detect_with_diagnostics", fake_detect)
    monkeypatch.setenv("ML_FIELD_DETECTOR_ENABLED", "true")
    monkeypatch.setenv("ML_FIELD_DETECTOR_SHADOW", "false")

    body = _post(_checkbox_png())
    ml_fields = [f for f in body["fields"] if f.get("source") == "ML"]
    assert len(ml_fields) == 1
    assert ml_fields[0]["type"] == "CHECKBOX"
