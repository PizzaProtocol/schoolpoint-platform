"""Forensic TEXT_FIELD audit: diagnostic tests pinning the Stage 2 finding.

Root cause (proven, see docs/ai/ml-textfield-forensic.md):
the trained RTMDet-tiny head never emits class 1 (TEXT_FIELD) — its
sigmoid branch sits at the bias floor (~0.01) on all levels/images, so
zero TF predictions exist at any threshold. Threshold/NMS/ONNX/mapping/
matcher/coordinate layers are exonerated by construction + measurement.

Model-dependent tests skip cleanly when ml/work/run1/model.onnx is absent.
"""
from __future__ import annotations

import json
import os

import pytest

SERVICE_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(SERVICE_ROOT, "ml", "data", "annotations.json")
MODEL = os.path.join(SERVICE_ROOT, "ml", "work", "run1", "model.onnx")

needs_data = pytest.mark.skipif(not os.path.isfile(DATA), reason="ml/data not generated")
needs_model = pytest.mark.skipif(not os.path.isfile(MODEL), reason="model.onnx absent")


class TestMatcherExonerated:
    def test_matcher_matches_tf_when_predicted(self):
        from app.benchmark.image_benchmark import match_greedy

        gt = [{"class": "TEXT_FIELD", "bbox": (100, 500, 400, 12)}]
        pred = [{
            "candidateType": "TEXT_FIELD",
            "confidence": 0.8,
            "rect": {"x": 102, "y": 501, "width": 396, "height": 11},
        }]
        assert match_greedy(pred, gt, "TEXT_FIELD", 0.5) == (1, 0, 0)

    def test_empty_preds_is_fn_not_matcher_bug(self):
        from app.benchmark.image_benchmark import match_greedy

        gt = [{"class": "TEXT_FIELD", "bbox": (100, 500, 400, 12)}]
        assert match_greedy([], gt, "TEXT_FIELD", 0.5) == (0, 0, 1)


class TestMappingChainIntact:
    def test_class_ids(self):
        from app.detectors.image.ml_config import DEFAULT_CLASS_MAP

        assert DEFAULT_CLASS_MAP == {0: "CHECKBOX", 1: "TEXT_FIELD"}

    def test_benchmark_maps_both_provider_types(self):
        from app.benchmark.image_benchmark import _pred_class

        assert _pred_class({"candidateType": "CHECKBOX"}) == "CHECKBOX"
        assert _pred_class({"candidateType": "TEXT_FIELD"}) == "TEXT_FIELD"


class TestScaleMechanism:
    @needs_data
    def test_tf_height_substride_at_640(self):
        """99%+ of TEXT_FIELD boxes are < 8px tall at model input (stride floor)."""
        ds = json.load(open(DATA))
        imgs = {im["id"]: im for im in ds["images"]}
        hs = []
        for a in ds["annotations"]:
            if a["class"] != "TEXT_FIELD":
                continue
            im = imgs[a["image_id"]]
            hs.append(a["bbox"][3] * 640 / max(im["width"], im["height"]))
        assert len(hs) > 100
        frac = sum(1 for h in hs if h < 8) / len(hs)
        assert frac > 0.99, f"expected sub-stride TF, got {frac:.3f}"

    @needs_data
    def test_tf_present_in_all_splits(self):
        ds = json.load(open(DATA))
        imgs = {im["id"]: im for im in ds["images"]}
        per = {}
        for a in ds["annotations"]:
            if a["class"] == "TEXT_FIELD":
                per[imgs[a["image_id"]]["split"]] = per.get(imgs[a["image_id"]]["split"], 0) + 1
        assert set(per) == {"train", "val", "test"}, per


class TestRawPredictions:
    @needs_model
    def test_zero_tf_at_threshold_zero(self):
        """Pins the forensic finding: no TF prediction exists at any confidence."""
        import cv2
        import numpy as np
        import onnxruntime as ort

        from app.detectors.image.ml_provider import parse_detection_outputs

        sess = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
        iname = sess.get_inputs()[0].name
        ds = json.load(open(DATA))
        timgs = [im for im in ds["images"] if im["split"] == "test"][:3]
        assert timgs
        n_cb = n_tf = 0
        for im in timgs:
            img = cv2.imread(os.path.join(SERVICE_ROOT, "ml", "data", "images", im["file"]))
            rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            h, w = rgb.shape[:2]
            s = 640 / max(h, w)
            rs = cv2.resize(rgb, (round(w * s), round(h * s)))
            cv = np.full((640, 640, 3), 114, dtype=np.uint8)
            cv[: rs.shape[0], : rs.shape[1]] = rs
            t = (cv.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]
            out = sess.run(None, {iname: t})[0]
            for *_, cls in parse_detection_outputs([out], 0.0, {0: "CHECKBOX", 1: "TEXT_FIELD"}):
                if cls == "CHECKBOX":
                    n_cb += 1
                else:
                    n_tf += 1
        assert n_cb > 0, "expected CHECKBOX predictions (sanity)"
        assert n_tf == 0, f"expected zero TEXT_FIELD, got {n_tf}"
