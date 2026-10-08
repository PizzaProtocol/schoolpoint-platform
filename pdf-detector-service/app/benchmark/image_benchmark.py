"""Independent IMAGE benchmark: OpenCV vs ML vs OpenCV+ML.

Dataset JSON (see docs/ai/dataset-image-fields.md)::

    {
      "images": [
        {"id": "doc1/p1", "file": "doc1_p1.png", "width": 1000, "height": 1300,
         "document_id": "doc1", "split": "test"}
      ],
      "annotations": [
        {"image_id": "doc1/p1", "class": "CHECKBOX", "bbox": [x, y, w, h]}
      ]
    }

``bbox`` is in original image pixels, top-left origin. ``class`` is one of
CHECKBOX | TEXT_FIELD.

Evaluation level: CANDIDATE level (pre logical-grouping, post shared dedup),
in original pixel coordinates. Logical grouping merges lines by design, so
grouped fields are not comparable to per-object GT boxes — this is documented,
not hidden: the benchmark answers "which detector finds the objects", the API
integration test answers "does the response stay intact".

Matching: greedy IoU>=threshold per class (highest confidence first).
One GT box -> at most one TP; duplicates are FP.

Usage:
    python -m app.benchmark.image_benchmark --dataset data/bench.json \\
        --images data/images --split test --iou 0.5 --output out.json
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import time
from typing import Any

from app.detector.config import DetectorConfig
from app.detectors.image.fusion import (
    merge_ml_dicts_into_pool,
    ml_candidate_to_dict,
    rect_iou,
)
from app.detectors.image.ml_config import MLDetectorConfig
from app.detectors.image.ml_provider import MLImageFieldDetector
from app.detectors.image.opencv_provider import candidate_to_engine_dict
from app.services.detector_service import _deduplicate_fields
from app.services.image_detection import ImageDetectionEngine
from app.services.image_preprocessing import validate_and_decode_image

logger = logging.getLogger(__name__)

CLASSES = ("CHECKBOX", "TEXT_FIELD")


def load_dataset(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    images = {im["id"]: im for im in data.get("images", [])}
    anns: dict[str, list[dict[str, Any]]] = {im_id: [] for im_id in images}
    for a in data.get("annotations", []):
        if a.get("image_id") in anns and a.get("class") in CLASSES:
            try:
                x, y, w, h = (float(v) for v in a["bbox"])
            except Exception:
                continue
            if w <= 0 or h <= 0:
                continue
            anns[a["image_id"]].append({"class": a["class"], "bbox": (x, y, w, h)})
    return {"images": images, "annotations": anns}


def _pred_class(d: dict[str, Any]) -> str | None:
    ct = d.get("candidateType")
    if ct == "CHECKBOX" or d.get("type") == "CHECKBOX":
        return "CHECKBOX"
    if ct in ("HORIZONTAL_LINE", "DOTTED", "TEXT_FIELD", "INLINE_BLANK", "STANDALONE"):
        return "TEXT_FIELD"
    if d.get("type") == "TEXT":
        return "TEXT_FIELD"
    return None


def _decode_pages(data: bytes, mime: str, engine: ImageDetectionEngine):
    decoded = validate_and_decode_image(data, mime)
    return engine.image_to_pages(
        decoded.gray_original,
        decoded.gray_det,
        decoded.orig_width,
        decoded.orig_height,
        decoded.det_width,
        decoded.det_height,
        decoded.was_resized,
        decoded.mime,
        photo_transform=decoded.photo_transform,
        photo_diag=decoded.photo_diagnostics,
        color_det=decoded.color_det,
    )


def run_opencv(
    data: bytes, mime: str, engine: ImageDetectionEngine
) -> tuple[list[dict[str, Any]], float]:
    """OpenCV candidates mapped to original pixels (+ shared dedup)."""
    t0 = time.monotonic()
    pages = _decode_pages(data, mime, engine)
    fields_pt, _diag = engine.detect_on_pages(pages)
    dedup_diag: dict[str, Any] = {}
    deduped = _deduplicate_fields(fields_pt, iou_threshold=engine.cfg.dedup_iou_threshold, diagnostics=dedup_diag)
    mapped = engine.map_fields_to_original(deduped, pages[0])
    return mapped, (time.monotonic() - t0) * 1000.0


def run_ml(
    data: bytes,
    mime: str,
    engine: ImageDetectionEngine,
    provider: MLImageFieldDetector,
) -> tuple[list[dict[str, Any]], float]:
    """ML candidates mapped to original pixels. [] when unavailable."""
    t0 = time.monotonic()
    pages = _decode_pages(data, mime, engine)
    cands, _stats = provider.detect_with_diagnostics(pages[0])
    dicts = [ml_candidate_to_dict(c) for c in cands]
    mapped = engine.map_fields_to_original(dicts, pages[0])
    return mapped, (time.monotonic() - t0) * 1000.0


def run_combined(
    data: bytes,
    mime: str,
    engine: ImageDetectionEngine,
    provider: MLImageFieldDetector,
    iou_threshold: float = 0.5,
) -> tuple[list[dict[str, Any]], float]:
    """Experimental fusion in pt space, then mapped to original pixels."""
    t0 = time.monotonic()
    pages = _decode_pages(data, mime, engine)
    page = pages[0]
    oc_cands, _s = engine._opencv.detect_with_diagnostics(page)
    ml_cands, _s2 = provider.detect_with_diagnostics(page)
    oc_dicts = [candidate_to_engine_dict(c) for c in oc_cands]
    # Mirror the API enabled-path exactly: OpenCV pool -> shared dedup ->
    # same-class ML merge (one object -> one candidate) -> shared dedup.
    # NOTE: shared _deduplicate_fields isolates legacy source "CHECKBOX"
    # only; the merge step is what prevents ML/OpenCV checkbox duplicates.
    dedup_diag: dict[str, Any] = {}
    oc_dicts = _deduplicate_fields(oc_dicts, iou_threshold=engine.cfg.dedup_iou_threshold, diagnostics=dedup_diag)
    ml_dicts = [ml_candidate_to_dict(c) for c in ml_cands]
    dicts = merge_ml_dicts_into_pool(oc_dicts, ml_dicts, iou_threshold=iou_threshold)
    dicts = _deduplicate_fields(dicts, iou_threshold=engine.cfg.dedup_iou_threshold, diagnostics=dedup_diag)
    mapped = engine.map_fields_to_original(dicts, page)
    return mapped, (time.monotonic() - t0) * 1000.0


def match_greedy(
    preds: list[dict[str, Any]],
    gt: list[dict[str, Any]],
    cls: str,
    iou_threshold: float,
) -> tuple[int, int, int]:
    """Greedy per-class matching -> (TP, FP, FN)."""
    p = [d for d in preds if _pred_class(d) == cls]
    g = [a for a in gt if a["class"] == cls]
    p_sorted = sorted(p, key=lambda d: -float(d.get("confidence", 0.0)))
    used = [False] * len(g)
    tp = 0
    for d in p_sorted:
        r = d.get("rect", {})
        best, best_iou = -1, 0.0
        for i, a in enumerate(g):
            if used[i]:
                continue
            gx, gy, gw, gh = a["bbox"]
            iou = rect_iou(
                (float(r.get("x", 0)), float(r.get("y", 0)), float(r.get("width", 0)), float(r.get("height", 0))),
                (gx, gy, gw, gh),
            )
            if iou >= iou_threshold and iou > best_iou:
                best, best_iou = i, iou
        if best >= 0:
            used[best] = True
            tp += 1
    fp = len(p_sorted) - tp
    fn = len(g) - tp
    return tp, fp, fn


def pr_f1(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * p * r / (p + r) if (p + r) > 0 else 0.0
    return round(p, 4), round(r, 4), round(f1, 4)


def evaluate(
    dataset: dict[str, Any],
    images_dir: str,
    split: str = "test",
    iou_threshold: float = 0.5,
    engine: ImageDetectionEngine | None = None,
    ml_provider: MLImageFieldDetector | None = None,
) -> list[dict[str, Any]]:
    """Run all detectors over a split; returns per (detector, class) rows."""
    engine = engine or ImageDetectionEngine(DetectorConfig())
    ml_provider = ml_provider or MLImageFieldDetector(engine.cfg, MLDetectorConfig.from_env())
    images = dataset["images"]
    anns = dataset["annotations"]

    agg: dict[tuple[str, str], dict[str, float]] = {}
    for det in ("opencv", "ml", "combined"):
        for cls in CLASSES:
            agg[(det, cls)] = {"tp": 0, "fp": 0, "fn": 0, "ms": 0.0, "n": 0}

    tested = 0
    for im_id, im in images.items():
        if im.get("split", "test") != split:
            continue
        fpath = os.path.join(images_dir, im["file"])
        if not os.path.isfile(fpath):
            logger.warning("benchmark: missing image file %s", fpath)
            continue
        with open(fpath, "rb") as f:
            data = f.read()
        mime = _guess_mime(im["file"])
        gt = anns.get(im_id, [])
        try:
            oc, oc_ms = run_opencv(data, mime, engine)
        except Exception as e:
            logger.warning("benchmark opencv failed %s: %s", im_id, e)
            continue
        try:
            ml, ml_ms = run_ml(data, mime, engine, ml_provider)
        except Exception as e:
            logger.warning("benchmark ml failed %s: %s", im_id, e)
            ml, ml_ms = [], 0.0
        try:
            co, co_ms = run_combined(data, mime, engine, ml_provider, iou_threshold)
        except Exception as e:
            logger.warning("benchmark combined failed %s: %s", im_id, e)
            co, co_ms = [], 0.0
        for det, preds, ms in (("opencv", oc, oc_ms), ("ml", ml, ml_ms), ("combined", co, co_ms)):
            for cls in CLASSES:
                tp, fp, fn = match_greedy(preds, gt, cls, iou_threshold)
                a = agg[(det, cls)]
                a["tp"] += tp
                a["fp"] += fp
                a["fn"] += fn
                a["ms"] += ms
                a["n"] += 1
        tested += 1

    rows: list[dict[str, Any]] = []
    for (det, cls), a in agg.items():
        tp, fp, fn = int(a["tp"]), int(a["fp"]), int(a["fn"])
        p, r, f1 = pr_f1(tp, fp, fn)
        rows.append(
            {
                "detector": det,
                "class": cls,
                "images": int(a["n"]),
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "precision": p,
                "recall": r,
                "f1": f1,
                "latency_ms_mean": round(a["ms"] / a["n"], 2) if a["n"] else 0.0,
            }
        )
    rows.append({"detector": "_meta", "images_tested": tested, "split": split, "iou": iou_threshold})
    return rows


def _guess_mime(filename: str) -> str:
    fn = filename.lower()
    if fn.endswith(".png"):
        return "image/png"
    if fn.endswith(".webp"):
        return "image/webp"
    if fn.endswith((".tiff", ".tif")):
        return "image/tiff"
    return "image/jpeg"


def format_table(rows: list[dict[str, Any]]) -> str:
    lines = [
        "| Detector | Class | Precision | Recall | F1 | FP | FN | Latency |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        if row.get("detector") == "_meta":
            continue
        lines.append(
            f"| {row['detector']} | {row['class']} | {row['precision']:.3f} | "
            f"{row['recall']:.3f} | {row['f1']:.3f} | {row['fp']} | {row['fn']} | "
            f"{row['latency_ms_mean']:.1f}ms |"
        )
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description="IMAGE detector benchmark: OpenCV vs ML vs combined")
    ap.add_argument("--dataset", required=True, help="Dataset JSON path")
    ap.add_argument("--images", required=True, help="Directory with image files")
    ap.add_argument("--split", default="test")
    ap.add_argument("--iou", type=float, default=0.5)
    ap.add_argument("--output", default=None, help="JSON output path")
    args = ap.parse_args()

    dataset = load_dataset(args.dataset)
    rows = evaluate(dataset, args.images, split=args.split, iou_threshold=args.iou)
    print(format_table(rows))
    meta = next(r for r in rows if r.get("detector") == "_meta")
    print(f"\nimages_tested={meta['images_tested']} split={meta['split']} iou={meta['iou']}")
    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            json.dump(rows, f, indent=2)
        print(f"wrote {args.output}")


if __name__ == "__main__":
    main()
