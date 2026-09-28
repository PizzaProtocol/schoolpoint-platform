"""TEXT_FIELD representation variants (Stage 3.2, deterministic).

Same images, same document-level split, same CHECKBOX boxes — only
TEXT_FIELD bbox geometry changes.

Locked semantics (user decision):
  A = current: original bbox unchanged (baseline, = Stage 2 run1).
  B = min_height_down: the line is the TOP edge of the answer area;
      the box grows DOWNWARD to H: (x, y, w, max(h, H)).
  C = centered: symmetric expansion around the line center:
      cy = y + h/2; (x, cy - H/2, w, max(h, H)).

Width is never changed. Derived boxes are clipped to the image.
CHECKBOX annotations pass through byte-identical.

Output per variant dir:
  annotations.json   minimal benchmark-native format (spec section 3)
  coco.json          COCO export (same image order/ids as source)
  representation.json  contract: id/formula/parameters + per-box mapping
Then run ml/training/make_splits.py --data <variant> for coco_{train,val,test}.json.

Usage:
  .venv/bin/python ml/dataset/represent.py --src ml/data --out ml/data-repr-b24 \\
      --variant B --height 24
"""
from __future__ import annotations

import argparse
import json
import os
import sys

FORMULAS = {
    "A": "derived = original (baseline, no change)",
    "B": "derived = (x, y, w, max(h, H)): line is the top edge, growth downward",
    "C": "derived = (x, cy - H/2, w, max(h, H)) with cy = y + h/2: symmetric",
}


def derive(variant: str, bbox: list[float], H: float, img_w: int, img_h: int) -> list[float]:
    x, y, w, h = (float(v) for v in bbox)
    if variant == "A":
        nx, ny, nw, nh = x, y, w, h
    elif variant == "B":
        nx, ny, nw, nh = x, y, w, max(h, H)
    elif variant == "C":
        cy = y + h / 2.0
        nh = max(h, H)
        nx, ny, nw = x, cy - nh / 2.0, w
    else:
        raise ValueError(f"unknown variant {variant!r}")
    # Clip to image (edge case: line near border, tiny boxes).
    nx = max(0.0, min(nx, img_w - 1))
    ny = max(0.0, min(ny, img_h - 1))
    nw = max(1.0, min(nw, img_w - nx))
    nh = max(1.0, min(nh, img_h - ny))
    return [round(nx, 1), round(ny, 1), round(nw, 1), round(nh, 1)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="source dataset dir (ml/data)")
    ap.add_argument("--out", required=True, help="variant output dir")
    ap.add_argument("--variant", required=True, choices=("A", "B", "C"))
    ap.add_argument("--height", type=float, default=24.0)
    args = ap.parse_args()

    with open(os.path.join(args.src, "annotations.json")) as f:
        ds = json.load(f)
    with open(os.path.join(args.src, "coco.json")) as f:
        coco = json.load(f)
    with open(os.path.join(args.src, "manifest.json")) as f:
        manifest = json.load(f)

    images = ds["images"]
    dim = {im["id"]: (im["width"], im["height"]) for im in images}
    file_of = {im["file"]: im["id"] for im in images}

    out_anns, mapping = [], []
    n_tf = n_cb = 0
    for n, a in enumerate(ds["annotations"]):
        W, H = dim[a["image_id"]]
        if a["class"] == "TEXT_FIELD":
            d = derive(args.variant, list(a["bbox"]), args.height, W, H)
            n_tf += 1
        else:
            d = [round(float(v), 1) for v in a["bbox"]]
            n_cb += 1
        out_anns.append({"image_id": a["image_id"], "class": a["class"], "bbox": d})
        mapping.append({
            "source_annotation_id": n,
            "image_id": a["image_id"],
            "class": a["class"],
            "original_bbox": [round(float(v), 1) for v in a["bbox"]],
            "derived_bbox": d,
        })

    # COCO: same image order/ids; remap TF bboxes by file+original box match.
    key_of = {}
    for m in mapping:
        if m["class"] == "TEXT_FIELD":
            key_of[(m["image_id"], tuple(m["original_bbox"]))] = m["derived_bbox"]
    id_of = {c["id"]: c for c in coco["images"]}
    # coco image order == generation order; match via annotations.json file order
    coco_files = [c["file_name"] for c in coco["images"]]
    new_coco_anns = []
    for a in coco["annotations"]:
        cim = id_of[a["image_id"]]
        mid = file_of[cim["file_name"]]
        if a["category_id"] == 1:  # TEXT_FIELD
            d = key_of.get((mid, tuple(a["bbox"])))
            if d is None:  # float-rounding fallback: match by index order
                print(f"WARNING: coco/tf remap miss {cim['file_name']} {a['bbox']}")
                d = list(a["bbox"])
            x, y, w, h = d
        else:
            x, y, w, h = a["bbox"]
        new_coco_anns.append({**a, "bbox": [x, y, w, h], "area": round(w * h, 1)})

    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, "annotations.json"), "w") as f:
        json.dump({"images": images, "annotations": out_anns}, f)
    with open(os.path.join(args.out, "coco.json"), "w") as f:
        json.dump({"images": coco["images"], "annotations": new_coco_anns,
                   "categories": coco["categories"]}, f)
    with open(os.path.join(args.out, "manifest.json"), "w") as f:
        json.dump({**manifest, "representation_derived_from": args.src}, f, indent=2)
    with open(os.path.join(args.out, "representation.json"), "w") as f:
        json.dump({
            "representation_id": args.variant,
            "formula": FORMULAS[args.variant],
            "parameters": {"H": args.height} if args.variant != "A" else {},
            "source": os.path.abspath(args.src),
            "checkbox": n_cb,
            "text_field": n_tf,
            "mapping": mapping,
        }, f)
    print(f"variant {args.variant} H={args.height}: images={len(images)} "
          f"CB={n_cb} TF={n_tf} -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
