"""Universal thin/light/colored CHECKBOX regression matrix (IMAGE-only).

Class under test: thin / light / colored / anti-aliased / JPEG-compressed
hollow rectangular checkbox outlines on raster images.

Covers: colors x geometry x formats x quality x context (positives) plus
glyph/line/table/border/decorative negatives, with precision/recall/F1
per bucket. A real-user JPEG hook runs only as test INPUT when the file
is present (never referenced by production code).
"""
from __future__ import annotations

import io
import os

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app

client = TestClient(app)

W, H = 1000, 800

# BGR colors (no semantic meaning — pure fixture variety).
COLORS = {
    "black": (0, 0, 0),
    "gray": (130, 130, 130),
    "light-gray": (190, 190, 190),
    "green": (140, 200, 140),
    "blue": (200, 150, 90),
    "red": (150, 140, 220),
}

REAL_JPEG = os.environ.get(
    "SCHOOLPOINT_REAL_JPEG",
    "/mnt/data/5EA14BE2-9727-4192-95C0-6E9DFBDF366F.jpeg",
)


def _canvas(w: int = W, h: int = H) -> np.ndarray:
    return np.ones((h, w, 3), dtype=np.uint8) * 255


def _draw_checkbox(img: np.ndarray, x: int, y: int, size: int, color: tuple, thickness: int) -> tuple:
    cv2.rectangle(img, (x, y), (x + size, y + size), color, thickness)
    return (x, y, size, size)


def _encode(img: np.ndarray, fmt: str = "PNG", jpeg_quality: int = 70, blur: float = 0.0):
    if blur > 0:
        k = 3
        img = cv2.GaussianBlur(img, (k, k), blur)
    if fmt == "PNG":
        _, buf = cv2.imencode(".png", img)
        return buf.tobytes(), "t.png", "image/png"
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    b = io.BytesIO()
    if fmt == "JPEG":
        pil.save(b, format="JPEG", quality=jpeg_quality)
        return b.getvalue(), "t.jpg", "image/jpeg"
    pil.save(b, format="WEBP")
    return b.getvalue(), "t.webp", "image/webp"


def _detect(img: np.ndarray, **enc):
    data, name, mime = _encode(img, **enc)
    resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["diagnostics"]["sourceType"] == "IMAGE"
    return [f for f in body["fields"] if f.get("type") == "CHECKBOX"]


def _iou(a: dict, b: tuple) -> float:
    ax, ay, aw, ah = a["x"], a["y"], a["width"], a["height"]
    bx, by, bw, bh = b
    ix1, iy1 = max(ax, bx), max(ay, by)
    ix2, iy2 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


def _matches(fields: list, gt: tuple) -> bool:
    # Ground-truth overlap: IoU>0.25 or center inside drawn box (tolerant to
    # input-height/box snapping). Fixture-only comparison, not prod logic.
    gx, gy, gw, gh = gt
    for f in fields:
        r = f["rect"]
        if _iou(r, gt) > 0.25:
            return True
        cx, cy = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
        if gx - 4 <= cx <= gx + gw + 4 and gy - 4 <= cy <= gy + gh + 4:
            if r["width"] < 3 * gw and r["height"] < 3 * gh:
                return True
    return False


# ---------------- POSITIVES ----------------

class TestColoredCheckboxPositives:
    @pytest.mark.parametrize("color_name", list(COLORS))
    def test_color_variety_png(self, color_name):
        img = _canvas()
        gt = _draw_checkbox(img, 300, 250, 36, COLORS[color_name], 2)
        assert _matches(_detect(img, fmt="PNG"), gt), color_name

    @pytest.mark.parametrize("thickness", [1, 2, 3])
    def test_border_thickness(self, thickness):
        img = _canvas()
        gt = _draw_checkbox(img, 300, 250, 36, COLORS["green"], thickness)
        assert _matches(_detect(img, fmt="PNG"), gt)

    @pytest.mark.parametrize("size", [24, 36, 60])
    def test_box_size(self, size):
        img = _canvas()
        gt = _draw_checkbox(img, 300, 250, size, COLORS["blue"], 2)
        assert _matches(_detect(img, fmt="PNG"), gt)

    @pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
    def test_formats(self, fmt):
        img = _canvas()
        gt = _draw_checkbox(img, 300, 250, 36, COLORS["green"], 1)
        assert _matches(_detect(img, fmt=fmt), gt)

    def test_jpeg_low_quality_and_blur(self):
        img = _canvas()
        gt = _draw_checkbox(img, 300, 250, 36, COLORS["light-gray"], 1)
        assert _matches(_detect(img, fmt="JPEG", jpeg_quality=55, blur=0.8), gt)

    def test_beside_text_and_right_side(self):
        img = _canvas()
        cv2.putText(img, "Most people do the same things every day.", (60, 200),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.9, (40, 40, 40), 2)
        gt = _draw_checkbox(img, 800, 160, 34, COLORS["green"], 1)
        fields = _detect(img, fmt="JPEG")
        assert _matches(fields, gt)
        # Neighbor text must not be absorbed: box stays small and square.
        hit = [f for f in fields if _iou(f["rect"], gt) > 0.25]
        assert hit and hit[0]["rect"]["width"] < 120

    def test_multiple_checkboxes(self):
        img = _canvas()
        gts = [
            _draw_checkbox(img, 100, 200, 34, COLORS["black"], 2),
            _draw_checkbox(img, 100, 320, 34, COLORS["green"], 1),
            _draw_checkbox(img, 100, 440, 34, COLORS["red"], 2),
        ]
        fields = _detect(img, fmt="PNG")
        assert sum(1 for gt in gts if _matches(fields, gt)) >= 3

    def test_scaled_image(self):
        img = _canvas(1500, 1200)
        gt = _draw_checkbox(img, 900, 500, 54, COLORS["green"], 2)
        assert _matches(_detect(img, fmt="PNG"), gt)


# ---------------- NEGATIVES ----------------

NEGATIVE_TEXTS = ["O", "0", "D", "e", "a"]


class TestColoredCheckboxNegatives:
    @pytest.mark.parametrize("glyph", NEGATIVE_TEXTS)
    def test_glyphs_not_checkboxes(self, glyph):
        img = _canvas()
        cv2.putText(img, glyph, (400, 450), cv2.FONT_HERSHEY_SIMPLEX, 4.0, (0, 0, 0), 3)
        assert _detect(img, fmt="PNG") == []

    def test_dense_text_no_checkbox(self):
        img = _canvas()
        cv2.putText(img, "What are the benefits of going to bed early?", (60, 300),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        cv2.putText(img, "Are these sentences true (T) or false (F)?", (60, 360),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        assert _detect(img, fmt="JPEG") == []

    def test_underline_and_long_line_not_checkbox(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        fields = _detect(img, fmt="PNG")
        assert all(f["type"] != "CHECKBOX" for f in fields)

    def test_table_cells_not_checkboxes(self):
        img = _canvas()
        for i in range(4):
            y = 150 + i * 80
            cv2.rectangle(img, (100, y), (900, y + 80), (0, 0, 0), 2)
        cv2.line(img, (500, 150), (500, 470), (0, 0, 0), 2)
        assert _detect(img, fmt="PNG") == []

    def test_image_border_not_checkbox(self):
        img = _canvas()
        cv2.rectangle(img, (2, 2), (W - 3, H - 3), (0, 0, 0), 3)
        assert _detect(img, fmt="PNG") == []

    def test_small_bullet_not_checkbox(self):
        img = _canvas()
        cv2.circle(img, (200, 300), 8, (0, 0, 0), -1)
        assert _detect(img, fmt="PNG") == []


# ---------------- METRICS ----------------

class TestCheckboxMetrics:
    def _labeled_sets(self):
        positives: list[tuple[np.ndarray, tuple, str]] = []
        for cname, color in COLORS.items():
            img = _canvas()
            gt = _draw_checkbox(img, 300, 250, 36, color, 1 if cname != "black" else 2)
            bucket = "colored" if cname in ("green", "blue", "red") else "normal"
            positives.append((img, gt, bucket))
        img = _canvas()
        positives.append((img, _draw_checkbox(img, 300, 250, 22, COLORS["green"], 1), "small"))
        img = _canvas()
        positives.append((img, _draw_checkbox(img, 300, 250, 36, COLORS["light-gray"], 1), "thin"))
        negatives: list[np.ndarray] = []
        for glyph in NEGATIVE_TEXTS:
            img = _canvas()
            cv2.putText(img, glyph, (400, 450), cv2.FONT_HERSHEY_SIMPLEX, 4.0, (0, 0, 0), 3)
            negatives.append(img)
        img = _canvas()
        cv2.putText(img, "Hello world 123", (200, 400), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 0, 0), 2)
        negatives.append(img)
        return positives, negatives

    @staticmethod
    def _scores(tp: int, fp: int, fn: int):
        precision = tp / (tp + fp) if tp + fp else 1.0
        recall = tp / (tp + fn) if tp + fn else 1.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        return precision, recall, f1

    def test_precision_recall_f1(self):
        positives, negatives = self._labeled_sets()
        buckets: dict[str, list[int]] = {}
        for img, gt, bucket in positives:
            hit = _matches(_detect(img, fmt="JPEG"), gt)
            b = buckets.setdefault(bucket, [0, 0, 0])
            b[0] += int(hit)
            b[2] += int(not hit)
        fp_total = 0
        for img in negatives:
            fp_total += len(_detect(img, fmt="JPEG"))
        print("\nBucket metrics (tp, fp, fn, P, R, F1):")
        for bucket, (tp, _fp, fn) in sorted(buckets.items()):
            p, r, f1 = self._scores(tp, 0, fn)
            print(f"  {bucket:10s} tp={tp} fn={fn} P={p:.2f} R={r:.2f} F1={f1:.2f}")
            assert r >= 0.80, f"recall too low for {bucket}"
        p, r, f1 = self._scores(sum(b[0] for b in buckets.values()), fp_total, sum(b[2] for b in buckets.values()))
        print(f"  OVERALL    P={p:.2f} R={r:.2f} F1={f1:.2f} fp={fp_total}")
        assert fp_total == 0, f"glyph false positives: {fp_total}"
        assert f1 >= 0.85


# ---------------- REAL-USER JPEG HOOK ----------------

class TestRealUserJpegHook:
    @pytest.mark.skipif(not os.path.exists(REAL_JPEG), reason="real-user JPEG not mounted")
    def test_real_checkbox_detected_with_sane_geometry(self):
        data = open(REAL_JPEG, "rb").read()
        resp = client.post("/api/detect-fields", files={"file": ("real.jpg", data, "image/jpeg")})
        assert resp.status_code == 200
        body = resp.json()
        assert body["diagnostics"]["sourceType"] == "IMAGE"
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert len(cbs) >= 1, "real thin checkbox must be detected"
        for cb in cbs:
            r = cb["rect"]
            aspect = r["width"] / r["height"] if r["height"] else 0
            assert 0.7 <= aspect <= 1.3
            pages = body["diagnostics"]["pages"][0]
            assert 0 <= r["x"] < pages["width"] and 0 <= r["y"] < pages["height"]
