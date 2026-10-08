"""Unit tests for the ML IMAGE provider (adapter/parsing/coords, no model file)."""
from __future__ import annotations

import numpy as np
import pytest

from app.detectors.image.ml_config import DEFAULT_CLASS_MAP, MLDetectorConfig
from app.detectors.image.ml_provider import (
    letterbox_resize,
    map_model_box_to_det_pt,
    parse_detection_outputs,
)


def _cfg(**kw):
    base = {"enabled": True, "shadow": False, "model_path": None}
    base.update(kw)
    return MLDetectorConfig(
        enabled=base["enabled"],
        shadow=base["shadow"],
        model_path=base["model_path"],
    )


class TestLetterbox:
    def test_square_passthrough_geometry(self):
        img = np.ones((640, 640, 3), dtype=np.uint8) * 255
        canvas, scale, px, py = letterbox_resize(img, 640)
        assert canvas.shape == (640, 640, 3)
        assert scale == pytest.approx(1.0)
        assert (px, py) == (0.0, 0.0)

    def test_rect_scales_by_long_side(self):
        img = np.ones((300, 600, 3), dtype=np.uint8) * 255
        canvas, scale, px, py = letterbox_resize(img, 600)
        assert canvas.shape == (600, 600, 3)
        assert scale == pytest.approx(1.0)
        # Inverse: model box of the full content maps back to det pixels
        x = (600 - px) / scale
        assert x == pytest.approx(600.0)

    def test_empty_rejected(self):
        with pytest.raises(ValueError):
            letterbox_resize(np.zeros((0, 0, 3), dtype=np.uint8), 640)


class TestParseOutputs:
    def test_layout_a_n6(self):
        out = np.array([[10, 20, 50, 60, 0.9, 0], [0, 0, 5, 5, 0.1, 1]], dtype=np.float32)
        dets = parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP)
        assert len(dets) == 1
        assert dets[0][:4] == (10.0, 20.0, 50.0, 60.0)
        assert dets[0][5] == "CHECKBOX"

    def test_layout_a_batched(self):
        out = np.array([[[10, 20, 50, 60, 0.9, 1]]], dtype=np.float32)
        dets = parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP)
        assert len(dets) == 1 and dets[0][5] == "TEXT_FIELD"

    def test_layout_b_n5_plus_labels(self):
        boxes = np.array([[1, 2, 3, 4, 0.8]], dtype=np.float32)
        labels = np.array([0], dtype=np.int64)
        dets = parse_detection_outputs([boxes, labels], 0.5, DEFAULT_CLASS_MAP)
        assert len(dets) == 1 and dets[0][5] == "CHECKBOX"

    def test_layout_c_triple(self):
        boxes = np.array([[1, 2, 3, 4]], dtype=np.float32)
        scores = np.array([0.7])
        labels = np.array([1])
        dets = parse_detection_outputs([boxes, scores, labels], 0.5, DEFAULT_CLASS_MAP)
        assert len(dets) == 1 and dets[0][5] == "TEXT_FIELD"

    def test_confidence_filter(self):
        out = np.array([[1, 1, 2, 2, 0.49, 0]], dtype=np.float32)
        assert parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP) == []

    def test_unknown_class_skipped(self):
        out = np.array([[1, 1, 2, 2, 0.9, 7]], dtype=np.float32)
        assert parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP) == []

    def test_malformed_inputs(self):
        assert parse_detection_outputs([], 0.5, DEFAULT_CLASS_MAP) == []
        assert parse_detection_outputs(None, 0.5, DEFAULT_CLASS_MAP) == []
        assert parse_detection_outputs("garbage", 0.5, DEFAULT_CLASS_MAP) == []
        assert parse_detection_outputs([np.zeros((2, 3))], 0.5, DEFAULT_CLASS_MAP) == []

    def test_nan_coordinates_dropped(self):
        out = np.array([[np.nan, 1, 2, 2, 0.9, 0]], dtype=np.float32)
        assert parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP) == []

    def test_empty_detections(self):
        out = np.zeros((0, 6), dtype=np.float32)
        assert parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP) == []


class TestMapBox:
    def _args(self, **kw):
        a = {
            "scale": 1.0, "pad_x": 0.0, "pad_y": 0.0,
            "det_w": 640, "det_h": 640, "detector_scale": 2.0,
            "page_w_pt": 320.0, "page_h_pt": 320.0,
        }
        a.update(kw)
        return a

    def test_center_box_roundtrip(self):
        # det px box (100,100)-(200,150) top-left -> pt bottom-left
        m = map_model_box_to_det_pt(100, 100, 200, 150, **self._args())
        assert m is not None
        x, y, w, h = m
        assert (x, w, h) == pytest.approx((50.0, 50.0, 25.0))
        assert y == pytest.approx(320.0 - 75.0)

    def test_out_of_bounds_clamped(self):
        m = map_model_box_to_det_pt(-50, -50, 700, 700, **self._args())
        assert m is not None
        x, y, w, h = m
        assert x >= 0 and y >= 0
        assert x + w <= 320.0 + 1e-6 and y + h <= 320.0 + 1e-6

    def test_fully_outside_returns_none(self):
        assert map_model_box_to_det_pt(700, 700, 800, 800, **self._args()) is None

    def test_degenerate_returns_none(self):
        assert map_model_box_to_det_pt(10, 10, 10, 20, **self._args()) is None
        assert map_model_box_to_det_pt(20, 10, 10, 20, **self._args()) is None

    def test_nonfinite_returns_none(self):
        assert map_model_box_to_det_pt(np.nan, 0, 1, 1, **self._args()) is None

    def test_letterbox_scale_applied(self):
        # 600px content letterboxed into 640 (scale=640/600), box in model coords
        scale = 640 / 600
        m = map_model_box_to_det_pt(
            0, 0, 600 * scale, 300 * scale,
            **self._args(scale=scale, det_w=600, det_h=300,
                         page_w_pt=300.0, page_h_pt=150.0),
        )
        assert m is not None
        x, y, w, h = m
        assert (x, y, w, h) == pytest.approx((0.0, 0.0, 300.0, 150.0))


class TestProviderAvailability:
    def test_no_model_returns_empty(self):
        from app.adapters.image_page import ImagePage
        from app.detectors.image.ml_provider import MLImageFieldDetector

        gray = np.ones((100, 100), dtype=np.uint8) * 255
        page = ImagePage(
            image=gray, orig_width=100, orig_height=100, det_width=100,
            det_height=100, page_index=0, source_type="IMAGE", was_resized=False,
            scale_x=1.0, scale_y=1.0, detector_scale=2.0,
            page_width_pt=50.0, page_height_pt=50.0, metadata={},
        )
        prov = MLImageFieldDetector(ml_cfg=_cfg(model_path=None))
        assert prov.available is False
        cands, stats = prov.detect_with_diagnostics(page)
        assert cands == [] and stats["ml_available"] is False

    def test_missing_file_returns_empty(self):
        from app.detectors.image.ml_provider import MLImageFieldDetector

        prov = MLImageFieldDetector(ml_cfg=_cfg(model_path="/nonexistent/model.onnx"))
        assert prov.available is False

    def test_inactive_returns_empty(self):
        from app.adapters.image_page import ImagePage
        from app.detectors.image.ml_provider import MLImageFieldDetector

        gray = np.ones((100, 100), dtype=np.uint8) * 255
        page = ImagePage(
            image=gray, orig_width=100, orig_height=100, det_width=100,
            det_height=100, page_index=0, source_type="IMAGE", was_resized=False,
            scale_x=1.0, scale_y=1.0, detector_scale=2.0,
            page_width_pt=50.0, page_height_pt=50.0, metadata={},
        )
        cfg = MLDetectorConfig(enabled=False, shadow=False, model_path=None)
        prov = MLImageFieldDetector(ml_cfg=cfg)
        assert prov.detect(page) == []


class TestFakeSession:
    def test_end_to_end_with_stub_session(self, monkeypatch):
        from app.adapters.image_page import ImagePage
        from app.detectors.image import ml_provider as mp

        gray = np.ones((200, 200), dtype=np.uint8) * 255
        page = ImagePage(
            image=gray, orig_width=200, orig_height=200, det_width=200,
            det_height=200, page_index=0, source_type="IMAGE", was_resized=False,
            scale_x=1.0, scale_y=1.0, detector_scale=2.0,
            page_width_pt=100.0, page_height_pt=100.0, metadata={},
        )

        # Model input 640; content scale = 640/200 = 3.2.
        # Emit a model-space box for det-px (20,30)-(60,70).
        s = 640 / 200
        box = np.array([[20 * s, 30 * s, 60 * s, 70 * s, 0.93, 0]], dtype=np.float32)

        class StubSession:
            def get_inputs(self):
                class I:
                    name = "input"
                return [I()]

            def run(self, _o, _f):
                return [box]

        monkeypatch.setattr(mp.MLImageFieldDetector, "_get_session", lambda self: StubSession())
        prov = mp.MLImageFieldDetector(ml_cfg=_cfg(model_path="/tmp/fake.onnx"))
        monkeypatch.setattr(mp.os.path, "isfile", lambda _p: True)
        assert prov.available is True
        cands, stats = prov.detect_with_diagnostics(page)
        assert stats["ml_kept"] == 1
        c = cands[0]
        assert c.candidateType == "CHECKBOX" and c.sources == ["ML"]
        assert c.confidence == pytest.approx(0.93)
        # det px (20,30)-(60,70) -> pt: x=10, w=20, h=20, y=100-35=65
        assert (c.rect.x, c.rect.y, c.rect.width, c.rect.height) == pytest.approx((10.0, 65.0, 20.0, 20.0))
