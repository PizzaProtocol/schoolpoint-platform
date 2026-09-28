"""Seeded synthetic worksheet dataset generator (Stage 2).

Deterministic: same (--seed, --docs) always yields byte-identical images,
annotations and manifest. All randomness flows from numpy Generator streams
seeded per document. No external assets, no fonts, no network — license-clean.

Layout model (rows, top to bottom; annotated boxes never overlap):
  text paragraph (gray bars, background) | checkbox row | text-field row |
  hard-negative row | table block (cells may hold one annotated checkbox each)

Geometric degradations (rotation / perspective) transform GT corners with the
same matrix; boxes are stored as axis-aligned boxes of transformed corners,
clipped to the image. Photometric degradations never move boxes.

Output:
  data/images/<doc_id>_p0.<ext>      raster pages
  data/annotations.json              minimal benchmark-native format (spec §3)
  data/coco.json                     COCO export for MMDetection
  data/manifest.json                 generator version, seed, splits, sha256
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random  # noqa: F401 (kept: split shuffle uses random.Random)

import cv2
import numpy as np

GENERATOR_VERSION = "1.0.0"
CATEGORIES = [{"id": 0, "name": "CHECKBOX"}, {"id": 1, "name": "TEXT_FIELD"}]
CAT_ID = {"CHECKBOX": 0, "TEXT_FIELD": 1}

PAPERS = [
    (255, 255, 255), (255, 255, 255), (255, 255, 255),
    (250, 248, 240), (240, 246, 252), (246, 252, 240), (252, 240, 246),
]
BORDER_COLORS = [
    (0, 0, 0), (0, 0, 0), (0, 0, 0), (60, 60, 60), (110, 110, 110),
    (0, 150, 0), (0, 100, 200), (180, 60, 60), (120, 80, 160),
]
LINE_COLORS = [(0, 0, 0), (0, 0, 0), (0, 0, 0), (40, 40, 40), (0, 100, 200)]
GLYPHS = ["O", "0", "D", "e", "a", "C"]


def _aabb_of_transformed(rect, M):
    x, y, w, h = rect
    pts = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], dtype=np.float64)
    ones = np.ones((4, 1))
    t = (M @ np.hstack([pts, ones]).T).T
    if M.shape[0] == 3:  # perspective: homogenize
        t = t[:, :2] / t[:, 2:3]
    else:
        t = t[:, :2]
    x0, y0 = t.min(axis=0)
    x1, y1 = t.max(axis=0)
    return [float(x0), float(y0), float(x1 - x0), float(y1 - y0)]


def _draw_text_bars(img, rng, x, y, max_w, n_lines=2):
    """Unannotated printed-text simulation (filled gray bars)."""
    h_now = y
    for _ in range(n_lines):
        line_w = int(max_w * rng.uniform(0.55, 1.0))
        bar_h = int(rng.integers(8, 14))
        xx = x
        while xx < x + line_w:
            seg = int(min(rng.integers(25, 90), x + line_w - xx))
            cv2.rectangle(img, (xx, h_now), (xx + seg, h_now + bar_h), (90, 90, 90), -1)
            xx += seg + int(rng.integers(6, 16))
        h_now += bar_h + int(rng.integers(6, 12))
    return h_now


def _draw_checkbox(img, x, y, s, color, thick, radius):
    if radius <= 0:
        cv2.rectangle(img, (x, y), (x + s, y + s), color, thick, lineType=cv2.LINE_AA)
        return
    r = max(thick + 1, min(radius, s // 3))
    cv2.line(img, (x + r, y), (x + s - r, y), color, thick, cv2.LINE_AA)
    cv2.line(img, (x + r, y + s), (x + s - r, y + s), color, thick, cv2.LINE_AA)
    cv2.line(img, (x, y + r), (x, y + s - r), color, thick, cv2.LINE_AA)
    cv2.line(img, (x + s, y + r), (x + s, y + s - r), color, thick, cv2.LINE_AA)
    cv2.ellipse(img, (x + r, y + r), (r, r), 0, 180, 270, color, thick, cv2.LINE_AA)
    cv2.ellipse(img, (x + s - r, y + r), (r, r), 0, 270, 360, color, thick, cv2.LINE_AA)
    cv2.ellipse(img, (x + r, y + s - r), (r, r), 0, 90, 180, color, thick, cv2.LINE_AA)
    cv2.ellipse(img, (x + s - r, y + s - r), (r, r), 0, 0, 90, color, thick, cv2.LINE_AA)


def _draw_dotted_line(img, x, y, length, color):
    xx = x
    r = 2
    gap = 5
    while xx < x + length:
        cv2.circle(img, (xx, y), r, color, -1, lineType=cv2.LINE_AA)
        xx += 2 * r + gap


def _draw_glyph(img, rng, x, y, scale):
    ch = GLYPHS[int(rng.integers(0, len(GLYPHS)))]
    font = cv2.FONT_HERSHEY_SIMPLEX
    cv2.putText(img, ch, (x, y), font, scale, (40, 40, 40), 2, cv2.LINE_AA)


def _build_document(rng, doc_idx, out_dir):
    W = int(rng.integers(1100, 1700))
    H = int(rng.integers(1500, 2200))
    paper = PAPERS[int(rng.integers(0, len(PAPERS)))]
    img = np.full((H, W, 3), paper, dtype=np.uint8)
    boxes = []  # (x, y, w, h, class_name)

    margin = 70
    y = margin
    max_y = H - margin

    # Row plan: shuffled block types, always fits vertically by construction.
    n_rows = int(rng.integers(9, 15))
    for _ in range(n_rows):
        if y > max_y - 170:
            break
        kind = rng.choice(
            ["text", "checkbox", "textfield", "hardneg", "table"],
            p=[0.22, 0.24, 0.24, 0.15, 0.15],
        )
        avail_w = W - 2 * margin
        if kind == "text":
            y = _draw_text_bars(img, rng, margin, y, avail_w, int(rng.integers(1, 4))) + 18
        elif kind == "checkbox":
            n = int(rng.integers(1, 5))
            s_max = min(90, (avail_w - (n - 1) * 40) // n)
            s_min = min(24, s_max - 4)
            yy = y
            xx = margin
            row_h = 0
            for _ in range(n):
                s = int(rng.integers(max(14, s_min), max(20, s_max)))
                thick = int(rng.integers(1, 5))
                color = BORDER_COLORS[int(rng.integers(0, len(BORDER_COLORS)))]
                radius = int(rng.integers(0, 9)) if rng.random() < 0.35 else 0
                if rng.random() < 0.6:  # checkbox beside text bars
                    _draw_text_bars(img, rng, xx, yy, 130, 1)
                    bx = xx + 150
                else:
                    bx = xx
                _draw_checkbox(img, bx, yy, s, color, thick, radius)
                boxes.append((bx, yy, s, s, "CHECKBOX"))
                xx = bx + s + int(rng.integers(40, 110))
                row_h = max(row_h, s + 24)
                if xx > W - margin - 30:
                    break
            y = yy + row_h + 22
        elif kind == "textfield":
            n = int(rng.integers(1, 4))
            for _ in range(n):
                if y > max_y - 60:
                    break
                style = rng.choice(["solid", "dotted", "underscore"], p=[0.5, 0.3, 0.2])
                length = int(rng.integers(150, min(620, avail_w)))
                thick = int(rng.integers(1, 5))
                color = LINE_COLORS[int(rng.integers(0, len(LINE_COLORS)))]
                x0 = margin + (int(rng.integers(0, 260)) if rng.random() < 0.5 else 0)
                length = min(length, W - margin - x0)
                if style == "dotted":
                    _draw_dotted_line(img, x0, y + 6, length, color)
                    boxes.append((x0, y, length, 12, "TEXT_FIELD"))
                else:
                    cv2.line(img, (x0, y + 6), (x0 + length, y + 6), color, thick, cv2.LINE_AA)
                    boxes.append((x0, y, length, max(10, thick + 6), "TEXT_FIELD"))
                if rng.random() < 0.5:  # line near text
                    _draw_text_bars(img, rng, x0, y + 22, min(300, avail_w // 2), 1)
                    y += 30
                y += int(rng.integers(34, 60))
            y += 10
        elif kind == "hardneg":
            # Glyphs row (O/0/D/e/a/C) — never annotated.
            xx = margin
            for _ in range(int(rng.integers(3, 8))):
                _draw_glyph(img, rng, xx, y + 40, float(rng.uniform(0.9, 1.8)))
                xx += int(rng.integers(45, 110))
                if xx > W - margin - 40:
                    break
            # Decorative rounded rect / circle / bullets / icon / separator.
            pick = int(rng.integers(0, 5))
            if pick == 0:
                cv2.circle(img, (W - margin - 60, y + 20), 26, (80, 80, 80), 2, cv2.LINE_AA)
            elif pick == 1:
                cv2.rectangle(img, (W - margin - 220, y), (W - margin - 40, y + 44), (80, 80, 80), 2, cv2.LINE_AA)
            elif pick == 2:
                for i in range(3):
                    cv2.circle(img, (margin + 200 + i * 26, y + 20), 5, (60, 60, 60), -1)
            elif pick == 3:
                pts = np.array([[margin + 200, y + 36], [margin + 214, y + 6], [margin + 228, y + 36]], np.int32)
                cv2.polylines(img, [pts], True, (80, 80, 80), 2, cv2.LINE_AA)
            else:
                cv2.line(img, (margin, y + 44), (W - margin, y + 44), (70, 70, 70), 3, cv2.LINE_AA)
            y += 78
        else:  # table block: grid lines unannotated; some cells hold a checkbox
            cols = int(rng.integers(2, 5))
            rows = int(rng.integers(2, 4))
            cw = min(220, avail_w // cols)
            chh = int(rng.integers(70, 110))
            if y + rows * chh > max_y:  # does not fit -> filler text row
                y = _draw_text_bars(img, rng, margin, y, avail_w, 2) + 18
                continue
            x0 = margin
            for rr in range(rows):
                for cc in range(cols):
                    cx, cy = x0 + cc * cw, y + rr * chh
                    cv2.rectangle(img, (cx, cy), (cx + cw, cy + chh), (100, 100, 100), 2, cv2.LINE_AA)
                    if rng.random() < 0.35 and cx + 44 < x0 + cols * cw - 10:
                        s = int(rng.integers(26, 44))
                        _draw_checkbox(img, cx + 14, cy + (chh - s) // 2, s, (0, 0, 0), 2, 0)
                        boxes.append((cx + 14, cy + (chh - s) // 2, s, s, "CHECKBOX"))
            y += rows * chh + 24

    # Image border frame (structural hard negative, unannotated).
    cv2.rectangle(img, (8, 8), (W - 8, H - 8), (120, 120, 120), 3)

    # ---- Degradation profile (seeded) ----
    profile = rng.choice(
        ["clean", "clean", "blur", "jpeg", "noise", "rotated",
         "perspective", "lowcontrast", "shadow"],
        p=[0.2, 0.1, 0.12, 0.12, 0.1, 0.12, 0.08, 0.08, 0.08],
    )
    fmt = rng.choice(["png", "jpg", "webp"], p=[0.4, 0.4, 0.2])
    M = None
    if profile == "blur":
        img = cv2.GaussianBlur(img, (0, 0), sigmaX=float(rng.uniform(0.8, 1.8)))
    elif profile == "noise":
        n = rng.normal(0, float(rng.uniform(4, 10)), img.shape)
        img = np.clip(img.astype(np.float32) + n, 0, 255).astype(np.uint8)
    elif profile == "rotated":
        ang = float(rng.uniform(-1.8, 1.8))
        M = cv2.getRotationMatrix2D((W / 2, H / 2), ang, 1.0)
        img = cv2.warpAffine(img, M, (W, H), borderValue=paper,
                             flags=cv2.INTER_LINEAR)
    elif profile == "perspective":
        ins = float(rng.uniform(0.01, 0.03))
        dx, dy = int(W * ins), int(H * ins)
        src = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
        dst = np.float32([[dx, dy], [W - dx, dy + dy // 2],
                          [W - dx // 2, H - dy], [dx // 2, H - dy]])
        M = cv2.getPerspectiveTransform(src, dst)
        img = cv2.warpPerspective(img, M, (W, H), borderValue=paper,
                                  flags=cv2.INTER_LINEAR)
    elif profile == "lowcontrast":
        img = np.clip(img.astype(np.float32) * 0.55 + 90, 0, 255).astype(np.uint8)
    elif profile == "shadow":
        yy = np.linspace(0.75, 1.0, H, dtype=np.float32)[:, None, None]
        img = np.clip(img.astype(np.float32) * yy, 0, 255).astype(np.uint8)

    if M is not None:
        moved = []
        for (x, y0, w, h, c) in boxes:
            nx, ny, nw, nh = _aabb_of_transformed((x, y0, w, h), M)
            moved.append((nx, ny, nw, nh, c))
        boxes = moved
    # Universal post-clip: any drawing overflow becomes a clipped valid box
    # or is dropped when degenerate.
    clipped = []
    for (x, y0, w, h, c) in boxes:
        nx = max(0.0, min(x, W - 1))
        ny = max(0.0, min(y0, H - 1))
        nw = max(0.0, min(w, W - nx))
        nh = max(0.0, min(h, H - ny))
        if nw >= 8 and nh >= 8:
            clipped.append((nx, ny, nw, nh, c))
    boxes = clipped

    ext = {"png": "png", "jpg": "jpg", "webp": "webp"}[fmt]
    quality = int(rng.integers(45, 96)) if fmt in ("jpg", "webp") or profile == "jpeg" else 95
    if profile == "jpeg" and fmt == "png":
        # JPEG artifacts even in PNG container path: compress cycle in memory.
        _, enc = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, quality])
        img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    fname = f"doc{doc_idx:03d}_p0.{ext}"
    fpath = os.path.join(out_dir, "images", fname)
    if ext == "jpg":
        cv2.imwrite(fpath, img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    elif ext == "webp":
        cv2.imwrite(fpath, img, [cv2.IMWRITE_WEBP_QUALITY, quality])
    else:
        cv2.imwrite(fpath, img)
    return fname, W, H, boxes, profile, fmt


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--docs", type=int, default=120)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    os.makedirs(os.path.join(args.out, "images"), exist_ok=True)
    images, anns_min, anns_coco = [], [], []
    coco_images, doc_ids = [], []
    ann_id = 0
    profiles: dict[str, int] = {}
    for d in range(args.docs):
        rng = np.random.default_rng(args.seed * 100003 + d)
        fname, W, H, boxes, profile, fmt = _build_document(rng, d, args.out)
        profiles[profile] = profiles.get(profile, 0) + 1
        doc_id = f"doc{d:03d}"
        doc_ids.append(doc_id)
        with open(os.path.join(args.out, "images", fname), "rb") as f:
            sha = hashlib.sha256(f.read()).hexdigest()
        img_id = f"{doc_id}/p0"
        images.append({"id": img_id, "file": fname, "width": W, "height": H,
                       "document_id": doc_id, "split": "train",
                       "profile": profile, "format": fmt, "sha256": sha})
        coco_images.append({"id": doc_ids.index(doc_id), "file_name": fname,
                            "width": W, "height": H})
        for (x, y, w, h, c) in boxes:
            anns_min.append({"image_id": img_id, "class": c,
                             "bbox": [round(x, 1), round(y, 1), round(w, 1), round(h, 1)]})
            anns_coco.append({"id": ann_id, "image_id": doc_ids.index(doc_id),
                              "category_id": CAT_ID[c],
                              "bbox": [round(x, 1), round(y, 1), round(w, 1), round(h, 1)],
                              "area": round(w * h, 1), "iscrowd": 0})
            ann_id += 1

    # Document-level split (seeded shuffle): 70/15/15.
    order = list(range(args.docs))
    s_rng = random.Random(args.seed * 13 + 7)
    s_rng.shuffle(order)
    n_test = max(1, int(round(args.docs * 0.15)))
    n_val = max(1, int(round(args.docs * 0.15)))
    test_docs = {f"doc{i:03d}" for i in order[:n_test]}
    val_docs = {f"doc{i:03d}" for i in order[n_test:n_test + n_val]}
    for im in images:
        if im["document_id"] in test_docs:
            im["split"] = "test"
        elif im["document_id"] in val_docs:
            im["split"] = "val"

    with open(os.path.join(args.out, "annotations.json"), "w") as f:
        json.dump({"images": images, "annotations": anns_min}, f)
    with open(os.path.join(args.out, "coco.json"), "w") as f:
        json.dump({"images": coco_images, "annotations": anns_coco,
                   "categories": CATEGORIES}, f)
    manifest = {
        "generator": "ml/dataset/generate.py",
        "generator_version": GENERATOR_VERSION,
        "seed": args.seed,
        "documents": args.docs,
        "splits": {"train": args.docs - len(test_docs) - len(val_docs),
                   "val": len(val_docs), "test": len(test_docs)},
        "test_documents": sorted(test_docs),
        "val_documents": sorted(val_docs),
        "profiles": profiles,
        "classes": ["CHECKBOX", "TEXT_FIELD"],
    }
    with open(os.path.join(args.out, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    n_cb = sum(1 for a in anns_min if a["class"] == "CHECKBOX")
    n_tf = sum(1 for a in anns_min if a["class"] == "TEXT_FIELD")
    print(f"docs={args.docs} images={len(images)} anns={len(anns_min)} "
          f"CHECKBOX={n_cb} TEXT_FIELD={n_tf} seed={args.seed}")


if __name__ == "__main__":
    main()
