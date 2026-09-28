"""Build per-split COCO files from the dataset manifest (Stage 2).

Reads ml/data/coco.json + ml/data/manifest.json, writes
ml/data/coco_train.json / coco_val.json / coco_test.json.

The `test` split is materialized ONLY for the benchmark runner and the
6-checkbox-style independent evaluation. Training entrypoints must consume
train/val exclusively (train.py asserts the ann file contains no test docs).
"""
from __future__ import annotations

import argparse
import json
import os
import sys

ALLOWED_TRAIN_SPLITS = ("train", "val")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="dataset dir with coco.json")
    args = ap.parse_args()

    with open(os.path.join(args.data, "annotations.json")) as f:
        ds = json.load(f)
    with open(os.path.join(args.data, "coco.json")) as f:
        coco = json.load(f)
    split_of = {im["id"]: im["split"] for im in ds["images"]}
    doc_of = {im["id"]: im["document_id"] for im in ds["images"]}

    # image order in coco.json matches generation order (index == position)
    id_by_pos = {n: cim["id"] for n, cim in enumerate(coco["images"])}
    fname_by_pos = {n: cim["file_name"] for n, cim in enumerate(coco["images"])}
    # map coco image positions to minimal-format ids via file name
    file_to_id = {im["file"]: im["id"] for im in ds["images"]}

    per_split = {"train": [], "val": [], "test": []}
    for n, cim in enumerate(coco["images"]):
        mid = file_to_id.get(cim["file_name"])
        if mid is None:
            print(f"split error: coco image {cim['file_name']} not in annotations.json")
            return 1
        per_split[split_of[mid]].append(n)

    for split, positions in per_split.items():
        posset = set(positions)
        new_images = []
        old2new = {}
        for new_id, old_pos in enumerate(sorted(positions)):
            old2new[old_pos] = new_id
            cim = dict(coco["images"][old_pos])
            cim["id"] = new_id
            new_images.append(cim)
        new_anns = []
        for new_aid, a in enumerate([a for a in coco["annotations"] if a["image_id"] in posset]):
            na = dict(a)
            na["id"] = new_aid
            na["image_id"] = old2new[a["image_id"]]
            new_anns.append(na)
        with open(os.path.join(args.data, f"coco_{split}.json"), "w") as f:
            json.dump({"images": new_images, "annotations": new_anns,
                       "categories": coco["categories"]}, f)
        docs = sorted({doc_of[file_to_id[coco["images"][p]["file_name"]]] for p in positions})
        print(f"coco_{split}.json: images={len(new_images)} anns={len(new_anns)} docs={len(docs)}")
    # Leakage assertion: no document across splits.
    seen: dict[str, str] = {}
    for im in ds["images"]:
        d = im["document_id"]
        if d in seen and seen[d] != im["split"]:
            print(f"LEAKAGE: document {d} in {seen[d]} and {im['split']}")
            return 1
        seen[d] = im["split"]
    print("split leakage check: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
