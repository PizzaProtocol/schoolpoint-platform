"""Test-only 6-checkbox regression fixture (Stage 2).

Problematic style from the missing real JPEGs: mixed border colors, thin
borders, rounded corners, blur, JPEG artifacts, low contrast. NEVER used for
training/validation/tuning — evaluation only. Deterministic via --seed.

Output: images + annotations.json (minimal format) + README note.
Expected: exactly 6 CHECKBOX per page (+ unannotated text lines nearby).
"""
from __future__ import annotations

import argparse
import json
import os

import cv2
import numpy as np

from ml.dataset.generate import _draw_checkbox, _draw_text_bars  # noqa: E402


def _build_page(rng, out_dir, page_idx, seed_note):
    W, H = 1400, 1900
    img = np.full((H, W, 3), (252, 252, 250), dtype=np.uint8)
    boxes = []
    # Six checkboxes, two columns x three rows, mixed styles.
    styles = [
        ((0, 0, 0), 1, 0),        # thin black
        ((110, 110, 110), 2, 0),  # gray
        ((0, 150, 0), 1, 0),      # thin green (colored)
        ((0, 100, 200), 2, 6),    # blue rounded
        ((60, 60, 60), 3, 0),     # thick dark
        ((150, 80, 80), 1, 8),    # thin muted-red rounded
    ]
    xs = [220, 760]
    ys = [300, 800, 1300]
    k = 0
    for r in range(3):
        for c in range(2):
            color, thick, radius = styles[k]
            s = int(rng.integers(52, 72))
            x, y = xs[c] + int(rng.integers(-15, 15)), ys[r] + int(rng.integers(-10, 10))
            _draw_text_bars(img, rng, x + s + 24, y + 8, 300, 1)
            _draw_checkbox(img, x, y, s, color, thick, radius)
            boxes.append((x, y, s, s))
            k += 1
    # Unannotated answer lines below (TEXT_FIELD context, not counted here).
    for i in range(3):
        y = 1650 + i * 70
        cv2.line(img, (220, y), (1180, y), (40, 40, 40), 2, cv2.LINE_AA)
    # Degradation: blur + JPEG + slight low contrast (problematic class).
    img = cv2.GaussianBlur(img, (0, 0), sigmaX=1.2)
    img = np.clip(img.astype(np.float32) * 0.8 + 40, 0, 255).astype(np.uint8)
    _, enc = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 55])
    img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    fname = f"sixcb_p{page_idx}.jpg"
    cv2.imwrite(os.path.join(out_dir, "images", fname),
                img, [cv2.IMWRITE_JPEG_QUALITY, 60])
    Hh, Ww = img.shape[:2]
    return fname, Ww, Hh, boxes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--pages", type=int, default=3)
    ap.add_argument("--seed", type=int, default=20260706)
    args = ap.parse_args()
    os.makedirs(os.path.join(args.out, "images"), exist_ok=True)
    images, anns = [], []
    for p in range(args.pages):
        rng = np.random.default_rng(args.seed + p)
        fname, W, H, boxes = _build_page(rng, args.out, p, args.seed)
        img_id = f"sixcb/p{p}"
        images.append({"id": img_id, "file": fname, "width": W, "height": H,
                       "document_id": f"sixcb{p}", "split": "test"})
        for (x, y, s, _s2) in boxes:
            anns.append({"image_id": img_id, "class": "CHECKBOX",
                         "bbox": [x, y, s, s]})
    with open(os.path.join(args.out, "annotations.json"), "w") as f:
        json.dump({"images": images, "annotations": anns}, f)
    print(f"six-checkbox regression: pages={args.pages} expected_per_page=6 "
          f"total_cb={len(anns)} seed={args.seed} (TEST-ONLY, never train)")


if __name__ == "__main__":
    main()
