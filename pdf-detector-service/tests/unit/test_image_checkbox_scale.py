"""Regression: IMAGE checkbox gates must be resolution-invariant.

Rasters carry no DPI metadata, but the pt thresholds (checkbox size floors and
the small-box glyph gate at IMAGE_SMALL_BOX_MAX_PT) are absolute. Reading an
uploaded raster with cfg.scale — the PDF render scale, dpi=150 — made every
object measure proportionally larger in pt: on a 300dpi A4 upload a 6.7pt
glyph loop read as 13.4pt, skipped the <10pt glyph gate and was emitted as a
CHECKBOX. image_effective_scale() derives the px->pt scale from the raster's
own size against the A4 reference page instead.

The emitted rect must stay in the nominal cfg.scale space — that is the
contract map_fields_to_original relies on.
"""
from __future__ import annotations

import cv2
import numpy as np
import pytest

from app.detector.config import DetectorConfig
from app.detectors.image.rules import (
    IMAGE_SMALL_BOX_MAX_PT,
    _is_image_small_box_fp,
    image_effective_scale,
)

# A4 at the PDF render scale is the reference; 300dpi is 2x that.
A4_W_PT = 595.5
A4_H_PT = 841.9


class _C:
    def __init__(self, rect) -> None:
        self.rect = rect
        self.metadata: dict = {}


def _nominal_candidate(w_pt: float, h_pt: float, cfg: DetectorConfig):
    return _C(type("R", (), {"width": w_pt, "height": h_pt})())


class TestEffectiveScale:
    def test_pdf_render_scale_is_identity(self, cfg: DetectorConfig):
        det_w = int(round(A4_W_PT * cfg.scale))
        det_h = int(round(A4_H_PT * cfg.scale))
        assert image_effective_scale(det_w, det_h, cfg) == pytest.approx(cfg.scale, rel=1e-3)

    def test_double_resolution_doubles_scale(self, cfg: DetectorConfig):
        det_w = int(round(A4_W_PT * cfg.scale * 2))
        det_h = int(round(A4_H_PT * cfg.scale * 2))
        assert image_effective_scale(det_w, det_h, cfg) == pytest.approx(cfg.scale * 2, rel=1e-3)

    def test_landscape_uses_width_reference(self, cfg: DetectorConfig):
        det_w = int(round(A4_H_PT * cfg.scale * 2))
        det_h = int(round(A4_W_PT * cfg.scale * 2))
        assert image_effective_scale(det_w, det_h, cfg) == pytest.approx(cfg.scale * 2, rel=1e-3)

    def test_degenerate_falls_back_to_cfg_scale(self, cfg: DetectorConfig):
        assert image_effective_scale(0, 0, cfg) == pytest.approx(cfg.scale)


class TestSmallBoxGateIsPhysical:
    """The gate must classify by PHYSICAL pt, not by the inflated nominal rect."""

    def test_glyph_loop_at_high_resolution_is_a_false_positive(self, cfg: DetectorConfig):
        gate_scale = cfg.scale * 2
        # 6.7pt glyph loop on a 300dpi raster: nominal rect reads 13.4pt.
        physical = 6.7
        nominal = physical * gate_scale / cfg.scale
        cand = _nominal_candidate(nominal, nominal * 1.15, cfg)
        cand.metadata = {"approx_vertices": 12, "rectangularity": 0.71, "has_child": True}
        assert _is_image_small_box_fp(cand, cfg, gate_scale) is True

    def test_same_glyph_is_rejected_by_gate_at_nominal_resolution(self, cfg: DetectorConfig):
        cand = _nominal_candidate(6.7, 7.7, cfg)
        cand.metadata = {"approx_vertices": 12, "rectangularity": 0.71, "has_child": True}
        assert _is_image_small_box_fp(cand, cfg, cfg.scale) is True

    def test_real_small_checkbox_survives_at_high_resolution(self, cfg: DetectorConfig):
        gate_scale = cfg.scale * 2
        # 8.2pt hollow square: below the glyph gate, but with the real signature.
        physical = 8.2
        nominal = physical * gate_scale / cfg.scale
        cand = _nominal_candidate(nominal, nominal, cfg)
        cand.metadata = {"approx_vertices": 4, "rectangularity": 0.95, "has_child": True}
        assert _is_image_small_box_fp(cand, cfg, gate_scale) is False

    def test_large_box_bypasses_gate_at_any_resolution(self, cfg: DetectorConfig):
        gate_scale = cfg.scale * 2
        physical = IMAGE_SMALL_BOX_MAX_PT + 2.0
        nominal = physical * gate_scale / cfg.scale
        cand = _nominal_candidate(nominal, nominal, cfg)
        cand.metadata = {"approx_vertices": 9, "rectangularity": 0.6, "has_child": False}
        assert _is_image_small_box_fp(cand, cfg, gate_scale) is False

    def test_legacy_single_argument_call_still_works(self, cfg: DetectorConfig):
        cand = _nominal_candidate(6.7, 7.7, cfg)
        cand.metadata = {"approx_vertices": 12, "rectangularity": 0.71, "has_child": True}
        assert _is_image_small_box_fp(cand) is True


class TestGlyphsNeverBecomeCheckboxes:
    """End-to-end: glyph loops stay FP-free across resolutions."""

    @pytest.mark.parametrize("dpi", [150, 200, 300, 400])
    def test_glyph_ring_not_checkbox_at_any_dpi(self, dpi: int, cfg: DetectorConfig):
        from fastapi.testclient import TestClient

        from app.main import app

        scale = dpi / 72.0
        w = int(round(A4_W_PT * scale))
        h = int(round(A4_H_PT * scale))
        img = np.ones((h, w, 3), dtype=np.uint8) * 255
        cv2.putText(img, "O0DeaCgo", (int(60 * scale), int(200 * scale)),
                    cv2.FONT_HERSHEY_SIMPLEX, 3.0 * scale, (0, 0, 0), max(1, int(2 * scale)))
        _, buf = cv2.imencode(".png", img)
        body = TestClient(app).post(
            "/api/detect-fields", files={"file": ("g.png", buf.tobytes(), "image/png")}
        ).json()
        assert [f for f in body["fields"] if f.get("type") == "CHECKBOX"] == []


@pytest.fixture
def cfg() -> DetectorConfig:
    return DetectorConfig()
