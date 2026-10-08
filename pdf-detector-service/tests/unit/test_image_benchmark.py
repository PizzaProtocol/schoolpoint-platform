"""Benchmark runner tests on synthetic fixtures (no trained model)."""
from __future__ import annotations

import json

import cv2
import numpy as np

from app.benchmark.image_benchmark import (
    evaluate,
    format_table,
    load_dataset,
    match_greedy,
    pr_f1,
)


def _checkbox_image(path, boxes):
    img = np.ones((500, 500, 3), dtype=np.uint8) * 255
    for (x, y, s) in boxes:
        cv2.rectangle(img, (x, y), (x + s, y + s), (0, 0, 0), 2)
    cv2.imwrite(path, img)


def test_pr_f1_math():
    assert pr_f1(2, 0, 0) == (1.0, 1.0, 1.0)
    assert pr_f1(0, 0, 0) == (0.0, 0.0, 0.0)
    p, r, f1 = pr_f1(1, 1, 1)
    assert (p, r, f1) == (0.5, 0.5, 0.5)


def test_match_greedy_counts():
    preds = [
        {"rect": {"x": 0, "y": 0, "width": 10, "height": 10},
         "confidence": 0.9, "type": "CHECKBOX", "candidateType": "CHECKBOX"},
        {"rect": {"x": 100, "y": 100, "width": 10, "height": 10},
         "confidence": 0.9, "type": "CHECKBOX", "candidateType": "CHECKBOX"},
    ]
    gt = [{"class": "CHECKBOX", "bbox": (0, 0, 10, 10)}]
    assert match_greedy(preds, gt, "CHECKBOX", 0.5) == (1, 1, 0)
    assert match_greedy(preds, gt, "TEXT_FIELD", 0.5) == (0, 0, 0)


def test_load_dataset_skips_bad_records(tmp_path):
    ds = {
        "images": [
            {"id": "d/p", "file": "p.png", "width": 10, "height": 10,
             "document_id": "d", "split": "test"},
        ],
        "annotations": [
            {"image_id": "d/p", "class": "CHECKBOX", "bbox": [1, 1, 5, 5]},
            {"image_id": "d/p", "class": "NOPE", "bbox": [1, 1, 5, 5]},
            {"image_id": "missing", "class": "CHECKBOX", "bbox": [1, 1, 5, 5]},
            {"image_id": "d/p", "class": "CHECKBOX", "bbox": [1, 1, -5, 5]},
        ],
    }
    p = tmp_path / "ds.json"
    p.write_text(json.dumps(ds))
    loaded = load_dataset(str(p))
    assert len(loaded["annotations"]["d/p"]) == 1


def test_evaluate_smoke_without_model(tmp_path):
    # One synthetic image with a crisp black checkbox square.
    img_path = tmp_path / "page.png"
    _checkbox_image(str(img_path), [(80, 80, 44)])
    ds = {
        "images": [
            {"id": "doc1/p1", "file": "page.png", "width": 500, "height": 500,
             "document_id": "doc1", "split": "test"},
        ],
        "annotations": [
            {"image_id": "doc1/p1", "class": "CHECKBOX", "bbox": [80, 80, 44, 44]},
        ],
    }
    ds_path = tmp_path / "ds.json"
    ds_path.write_text(json.dumps(ds))

    rows = evaluate(load_dataset(str(ds_path)), str(tmp_path), split="test")
    by = {(r["detector"], r["class"]): r for r in rows if r.get("detector") != "_meta"}
    # OpenCV must find the crisp synthetic checkbox (recall 1.0).
    oc = by[("opencv", "CHECKBOX")]
    assert oc["tp"] == 1 and oc["fn"] == 0
    assert oc["latency_ms_mean"] >= 0
    # No model file -> ML row is honestly zero.
    ml = by[("ml", "CHECKBOX")]
    assert (ml["tp"], ml["fp"], ml["fn"]) == (0, 0, 1)
    # Combined degenerates to OpenCV without a model.
    co = by[("combined", "CHECKBOX")]
    assert co["tp"] == 1 and co["fn"] == 0
    table = format_table(rows)
    assert "opencv" in table and "CHECKBOX" in table
