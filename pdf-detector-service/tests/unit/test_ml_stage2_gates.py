"""Stage 2 gates: dataset split/QA rules, training contract, ONNX contract, 6cb regression.

No model file, no training venv, no dataset files required — pure contract tests.
Real QA runs via ml/dataset/validate_qa.py; real benchmark via
app/benchmark/image_benchmark.py (see docs/ai/ml-stage2-report.md).
"""
from __future__ import annotations


def _doc_split_of(images):
    return {im["document_id"]: im["split"] for im in images}


def _find_leakage(images):
    seen: dict[str, str] = {}
    leaks = []
    for im in images:
        d, s = im["document_id"], im["split"]
        if d in seen and seen[d] != s:
            leaks.append((d, seen[d], s))
        seen[d] = s
    return leaks


def _validate_ann(ann, W, H):
    """Mirror of validate_qa.py geometry rules. Returns error string or None."""
    cls = ann.get("class")
    if cls not in ("CHECKBOX", "TEXT_FIELD"):
        return f"unknown class {cls!r}"
    bbox = ann.get("bbox")
    if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
        return "malformed bbox"
    try:
        x, y, w, h = (float(v) for v in bbox)
    except (TypeError, ValueError):
        return "non-numeric bbox"
    if w <= 0 or h <= 0:
        return "negative/zero size"
    if x < 0 or y < 0 or x + w > W + 1 or y + h > H + 1:
        return "out of bounds"
    return None


class TestDocumentSplit:
    def test_no_leakage_clean(self):
        images = [
            {"id": "d1/p0", "document_id": "d1", "split": "train"},
            {"id": "d1/p1", "document_id": "d1", "split": "train"},
            {"id": "d2/p0", "document_id": "d2", "split": "test"},
        ]
        assert _find_leakage(images) == []
        assert _doc_split_of(images) == {"d1": "train", "d2": "test"}

    def test_leakage_detected(self):
        images = [
            {"id": "d1/p0", "document_id": "d1", "split": "train"},
            {"id": "d1/p1", "document_id": "d1", "split": "test"},
        ]
        leaks = _find_leakage(images)
        assert len(leaks) == 1 and leaks[0][0] == "d1"

    def test_object_level_split_forbidden(self):
        # Same document must never span splits, even for different pages.
        images = [
            {"id": "doc042/p0", "document_id": "doc042", "split": "train"},
            {"id": "doc042/p1", "document_id": "doc042", "split": "val"},
        ]
        assert _find_leakage(images) != []


class TestAnnotationRules:
    def test_valid_boxes(self):
        assert _validate_ann({"class": "CHECKBOX", "bbox": [10, 20, 40, 38]}, 1000, 1500) is None
        assert _validate_ann({"class": "TEXT_FIELD", "bbox": [10, 20, 400, 12]}, 1000, 1500) is None

    def test_unknown_class(self):
        assert _validate_ann({"class": "RADIO", "bbox": [1, 1, 10, 10]}, 100, 100) is not None

    def test_negative_zero_oob(self):
        assert _validate_ann({"class": "CHECKBOX", "bbox": [1, 1, -5, 10]}, 100, 100) is not None
        assert _validate_ann({"class": "CHECKBOX", "bbox": [1, 1, 0, 10]}, 100, 100) is not None
        assert _validate_ann({"class": "CHECKBOX", "bbox": [95, 95, 10, 10]}, 100, 100) is not None
        assert _validate_ann({"class": "CHECKBOX", "bbox": [-1, 0, 10, 10]}, 100, 100) is not None

    def test_malformed(self):
        assert _validate_ann({"class": "CHECKBOX", "bbox": [1, 2, 3]}, 100, 100) is not None
        assert _validate_ann({"class": "CHECKBOX", "bbox": ["a", 1, 2, 3]}, 100, 100) is not None


class TestTrainingContract:
    def test_template_locked(self):
        import os

        tpl = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "ml",
            "training",
            "rtmdet_tiny_schoolpoint_template.py",
        )
        with open(tpl) as f:
            text = f.read()
        assert "num_classes=2" in text
        assert "CHECKBOX" in text and "TEXT_FIELD" in text
        assert "__SEED__" in text and "__MAX_EPOCHS__" in text
        assert "__INPUT_SIZE__" in text  # Stage 3.4: 640 default, 960 experiment
        # Document-safe augmentation only: no mosaic/mixup/crop transforms
        # in the actual pipeline (mentions in comments are allowed).
        for forbidden in ("'Mosaic'", "'MixUp'", "'RandomCrop'", '"Mosaic"', "type='Mosaic'"):
            assert forbidden not in text

    def test_render_defaults_to_640(self):
        import os
        import sys

        sys.path.insert(0, os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
        from ml.training.train import _render
        import tempfile

        tpl = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "ml", "training", "rtmdet_tiny_schoolpoint_template.py")
        with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
            out = f.name
        _render(tpl, out, {"__MMDET_TINY_CFG__": "X", "__DATA_ROOT__": "D",
                           "__WORK_DIR__": "W", "__LOAD_FROM__": "L",
                           "__SEED__": 42, "__MAX_EPOCHS__": 24,
                           "__BATCH_SIZE__": 8, "__INPUT_SIZE__": 640})
        with open(out) as f:
            text = f.read()
        assert "scale=(640, 640)" in text
        assert "__INPUT_SIZE__" not in text

    def test_class_ids(self):
        from app.detectors.image.ml_config import DEFAULT_CLASS_MAP

        assert DEFAULT_CLASS_MAP == {0: "CHECKBOX", 1: "TEXT_FIELD"}


class TestOnnxContract:
    def test_production_contract_constants(self):
        from app.detectors.image.ml_config import MLDetectorConfig

        # Production must stay opt-in: defaults are the contract.
        default = MLDetectorConfig()
        assert default.enabled is False
        assert default.shadow is True
        assert default.input_size == 640

    def test_output_layout_a_parses_to_both_classes(self):
        import numpy as np

        from app.detectors.image.ml_config import DEFAULT_CLASS_MAP
        from app.detectors.image.ml_provider import parse_detection_outputs

        out = np.array(
            [[10, 20, 50, 60, 0.9, 0], [0, 0, 100, 12, 0.8, 1]],
            dtype=np.float32,
        )
        dets = parse_detection_outputs([out], 0.5, DEFAULT_CLASS_MAP)
        assert [d[5] for d in dets] == ["CHECKBOX", "TEXT_FIELD"]


class TestSixCheckboxRegression:
    def _page(self, n=6):
        gt = [{"class": "CHECKBOX", "bbox": (100 + i * 200, 300, 60, 60)} for i in range(n)]
        preds = [
            {
                "candidateType": "CHECKBOX",
                "confidence": 0.9,
                "rect": {"x": 100 + i * 200, "y": 300, "width": 60, "height": 60},
            }
            for i in range(n)
        ]
        return gt, preds

    def test_expected_six_per_page(self):
        from app.benchmark.image_benchmark import match_greedy

        gt, preds = self._page(6)
        tp, fp, fn = match_greedy(preds, gt, "CHECKBOX", 0.5)
        assert (tp, fp, fn) == (6, 0, 0)

    def test_missed_one_is_fn(self):
        from app.benchmark.image_benchmark import match_greedy

        gt, preds = self._page(6)
        tp, fp, fn = match_greedy(preds[:5], gt, "CHECKBOX", 0.5)
        assert (tp, fp, fn) == (5, 0, 1)
