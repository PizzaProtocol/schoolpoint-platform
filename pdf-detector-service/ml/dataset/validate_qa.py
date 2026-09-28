"""Dataset QA gate (Stage 2). Fails closed: any ERROR blocks training.

Checks: missing/corrupt images, annotation integrity, bbox geometry
(negative/zero-area/OOB/degenerate), unknown classes, duplicate image hashes,
document-level split leakage, size/aspect/resolution distributions, balance.

Usage: python ml/dataset/validate_qa.py --data ml/data [--report ml/data/qa_report.json]
Exit code 0 = PASS (training allowed), 1 = FAIL (TRAINING BLOCKED).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys

import cv2

MIN_BOX_PX = 8
MAX_BOX_FRACTION = 0.95  # box covering nearly the whole page is structural, not a field


def _fail(errors, msg):
    errors.append(msg)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--report", default=None)
    ap.add_argument("--require-splits", default="train,val,test",
                    help="comma list, e.g. 'test' for test-only regression sets")
    args = ap.parse_args()
    required_splits = {s.strip() for s in args.require_splits.split(",") if s.strip()}

    errors: list[str] = []
    warnings: list[str] = []
    with open(os.path.join(args.data, "annotations.json")) as f:
        ds = json.load(f)
    images = {im["id"]: im for im in ds.get("images", [])}
    anns = ds.get("annotations", [])
    manifest = {}
    try:
        with open(os.path.join(args.data, "manifest.json")) as f:
            manifest = json.load(f)
    except FileNotFoundError:
        warnings.append("manifest.json missing (non-generator dataset?)")

    if not images:
        _fail(errors, "no images in dataset")
    if not anns:
        _fail(errors, "no annotations in dataset")

    seen_hashes: dict[str, str] = {}
    doc_split: dict[str, str] = {}
    sizes, aspects, resolutions = [], [], []
    cls_counts = {"CHECKBOX": 0, "TEXT_FIELD": 0}
    split_counts = {"train": 0, "val": 0, "test": 0}
    split_instances = {"train": 0, "val": 0, "test": 0}
    empty_images = []

    for im_id, im in images.items():
        for k in ("file", "width", "height", "document_id", "split"):
            if k not in im:
                _fail(errors, f"image {im_id} missing key {k}")
        split = im.get("split")
        if split not in split_counts:
            _fail(errors, f"image {im_id} has unknown split {split!r}")
            continue
        split_counts[split] += 1
        doc = im.get("document_id", "")
        if doc in doc_split and doc_split[doc] != split:
            _fail(errors, f"LEAKAGE: document {doc} in splits {doc_split[doc]} and {split}")
        doc_split[doc] = split
        fpath = os.path.join(args.data, "images", im.get("file", ""))
        if not os.path.isfile(fpath):
            _fail(errors, f"missing image file {fpath}")
            continue
        with open(fpath, "rb") as fh:
            h = hashlib.sha256(fh.read()).hexdigest()
        if h in seen_hashes:
            _fail(errors, f"duplicate image bytes: {im_id} == {seen_hashes[h]}")
        seen_hashes[h] = im_id
        if manifest and "sha256" in str(im):
            pass
        img = cv2.imread(fpath, cv2.IMREAD_UNCHANGED)
        if img is None:
            _fail(errors, f"corrupt/undecodable image {fpath}")
            continue
        ih, iw = img.shape[:2]
        if (iw, ih) != (im.get("width"), im.get("height")):
            _fail(errors, f"dimension mismatch {im_id}: header {(im.get('width'), im.get('height'))} vs actual {(iw, ih)}")
        resolutions.append((iw, ih))

    by_image: dict[str, list] = {i: [] for i in images}
    for n, a in enumerate(anns):
        im_id = a.get("image_id")
        cls = a.get("class")
        bbox = a.get("bbox")
        ctx = f"ann#{n} ({im_id})"
        if im_id not in images:
            _fail(errors, f"{ctx} references unknown image")
            continue
        if cls not in cls_counts:
            _fail(errors, f"{ctx} unknown class {cls!r}")
            continue
        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
            _fail(errors, f"{ctx} malformed bbox {bbox!r}")
            continue
        try:
            x, y, w, h = (float(v) for v in bbox)
        except (TypeError, ValueError):
            _fail(errors, f"{ctx} non-numeric bbox {bbox!r}")
            continue
        if w <= 0 or h <= 0:
            _fail(errors, f"{ctx} negative/zero size {bbox!r}")
            continue
        if w < MIN_BOX_PX or h < MIN_BOX_PX:
            warnings.append(f"{ctx} tiny box {bbox!r}")
        im = images[im_id]
        W, H = im.get("width", 0), im.get("height", 0)
        if x < 0 or y < 0 or x + w > W + 1 or y + h > H + 1:
            _fail(errors, f"{ctx} out of bounds {bbox!r} on {W}x{H}")
            continue
        if w > W * MAX_BOX_FRACTION and h > H * 0.5:
            warnings.append(f"{ctx} suspiciously large box {bbox!r}")
        cls_counts[cls] += 1
        split_instances[im.get("split", "train")] += 1
        sizes.append((w, h))
        aspects.append(w / h if h > 0 else 0)
        by_image[im_id].append(a)

    for im_id, lst in by_image.items():
        if not lst:
            empty_images.append(im_id)
    if empty_images:
        warnings.append(f"{len(empty_images)} images without annotations (hard-negative-only pages?): {empty_images[:5]}")

    # Overlap between annotated boxes on the same image (GT must be disjoint).
    for im_id, lst in by_image.items():
        for i in range(len(lst)):
            ax, ay, aw, ah = lst[i]["bbox"]
            for j in range(i + 1, len(lst)):
                bx, by, bw, bh = lst[j]["bbox"]
                ix = max(0.0, min(ax + aw, bx + bw) - max(ax, bx))
                iy = max(0.0, min(ay + ah, by + bh) - max(ay, by))
                if ix > 0 and iy > 0:
                    inter = ix * iy
                    if inter / min(aw * ah, bw * bh) > 0.05:
                        warnings.append(f"overlap {im_id}: ann {i} vs {j} ({inter:.0f}px²)")

    total = len(anns)
    cb, tf = cls_counts["CHECKBOX"], cls_counts["TEXT_FIELD"]
    if total > 0 and min(cb, tf) / max(cb, tf) < 0.25:
        warnings.append(f"class imbalance CHECKBOX={cb} TEXT_FIELD={tf}")
    for s in sorted(required_splits):
        if split_counts.get(s, 0) == 0:
            _fail(errors, f"empty required split {s}")

    def pct(q, data):
        if not data:
            return 0
        s = sorted(data)
        return round(s[min(len(s) - 1, int(q * len(s)))], 1)

    report = {
        "documents": len(doc_split),
        "images": len(images),
        "instances": total,
        "checkbox": cb,
        "text_field": tf,
        "splits_images": split_counts,
        "splits_instances": split_instances,
        "empty_images": len(empty_images),
        "box_width_px": {"p50": pct(0.5, [w for w, _ in sizes]), "p95": pct(0.95, [w for w, _ in sizes])},
        "box_height_px": {"p50": pct(0.5, [h for _, h in sizes]), "p95": pct(0.95, [h for _, h in sizes])},
        "aspect_ratio": {"p50": pct(0.5, aspects), "min": round(min(aspects), 2) if aspects else 0,
                         "max": pct(1.0, aspects)},
        "resolution": {"min": min(resolutions) if resolutions else None,
                       "max": max(resolutions) if resolutions else None},
        "errors": errors,
        "warnings": warnings[:50],
        "status": "PASS" if not errors else "FAIL",
    }
    out = args.report or os.path.join(args.data, "qa_report.json")
    with open(out, "w") as f:
        json.dump(report, f, indent=2)
    print(f"QA {report['status']}: docs={report['documents']} images={len(images)} "
          f"anns={total} CB={cb} TF={tf} splits={split_counts} "
          f"errors={len(errors)} warnings={len(warnings)}")
    for e in errors[:10]:
        print(f"  ERROR: {e}")
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
