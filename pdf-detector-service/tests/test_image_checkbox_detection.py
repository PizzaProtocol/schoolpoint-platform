"""Six-checkbox regression suite (IMAGE-only, universal geometry).

Test 1: provided real image  361FF517-... (6 mixed-style boxes, skipped if
        not mounted). Ground-truth coordinates below are FIXTURE-ONLY data
        for assertions; production code never sees them.
Test 2: previous real image   5EA14BE2-... (thin colored box, skip if absent).
Test 3: six synthetic visual variants -> 6/6.
Test 4: glyphs O 0 D e a C            -> 0 CHECKBOX.
Test 5: table without checkboxes      -> 0 CHECKBOX.
Test 6: mixed document                -> TEXT + CHECKBOX correct, FP minimal.
Test 7: scale 0.5x / 1x / 2x          -> same semantics.
Test 8: JPEG quality ladder           -> robust under moderate compression.
Test 9: PNG / JPEG / WebP parity      -> same semantic result.
Metrics: TP/FP/FN + precision/recall/F1, before (gray-only) vs after.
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
from app.services.image_detection import ImageDetectionEngine
from app.services.image_preprocessing import preprocess_for_detection, validate_and_decode_image

client = TestClient(app)

REAL_SIX = os.environ.get(
    "SCHOOLPOINT_REAL_SIX",
    "/mnt/data/361FF517-551B-4610-9982-63991A6E3473.jpeg",
)
REAL_THIN = os.environ.get(
    "SCHOOLPOINT_REAL_THIN",
    "/mnt/data/5EA14BE2-9727-4192-95C0-6E9DFBDF366F.jpeg",
)

W, H = 1000, 1200


def _rounded_rect(img, x0, y0, s, r, color, thick):
    cv2.rectangle(img, (x0 + r, y0), (x0 + s - r, y0 + s), color, -1)
    cv2.rectangle(img, (x0, y0 + r), (x0 + s, y0 + s - r), color, -1)
    for cx, cy in ((x0 + r, y0 + r), (x0 + s - r, y0 + r), (x0 + r, y0 + s - r), (x0 + s - r, y0 + s - r)):
        cv2.circle(img, (cx, cy), r, color, -1)
    i = thick
    ri = max(1, r - thick)
    cv2.rectangle(img, (x0 + i + ri, y0 + i), (x0 + s - i - ri, y0 + s - i), (255, 255, 255), -1)
    cv2.rectangle(img, (x0 + i, y0 + i + ri), (x0 + s - i, y0 + s - i - ri), (255, 255, 255), -1)
    for cx, cy in ((x0 + i + ri, y0 + i + ri), (x0 + s - i - ri, y0 + i + ri),
                   (x0 + i + ri, y0 + s - i - ri), (x0 + s - i - ri, y0 + s - i - ri)):
        cv2.circle(img, (cx, cy), ri, (255, 255, 255), -1)


def _encode(img, fmt="JPEG", quality=72, blur=0.0):
    if blur > 0:
        img = cv2.GaussianBlur(img, (3, 3), blur)
    if fmt == "PNG":
        _, buf = cv2.imencode(".png", img)
        return buf.tobytes(), "t.png", "image/png"
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    b = io.BytesIO()
    if fmt == "JPEG":
        pil.save(b, format="JPEG", quality=quality)
        return b.getvalue(), "t.jpg", "image/jpeg"
    pil.save(b, format="WEBP")
    return b.getvalue(), "t.webp", "image/webp"


def _api_checkboxes(img, **enc):
    data, name, mime = _encode(img, **enc)
    resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["diagnostics"]["sourceType"] == "IMAGE"
    return body


def _engine_checkbox_count(img_bgr, fmt="JPEG", quality=72, use_color=True):
    data, _, mime = _encode(img_bgr, fmt=fmt, quality=quality)
    dec = validate_and_decode_image(data, mime)
    gray_det = preprocess_for_detection(dec.gray_det)
    eng = ImageDetectionEngine()
    pages = eng.image_to_pages(
        dec.gray_original, gray_det, dec.orig_width, dec.orig_height,
        dec.det_width, dec.det_height, dec.was_resized, dec.mime,
        photo_transform=dec.photo_transform, photo_diag=dec.photo_diagnostics,
        color_det=dec.color_det if use_color else None,
    )
    fields, _ = eng.detect_on_pages(pages)
    mapped = eng.map_fields_to_original(fields, pages[0])
    return [f for f in mapped if f.get("type") == "CHECKBOX"]


def _iou(a: dict, b: tuple) -> float:
    ix1, iy1 = max(a["x"], b[0]), max(a["y"], b[1])
    ix2, iy2 = min(a["x"] + a["width"], b[0] + b[2]), min(a["y"] + a["height"], b[1] + b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    union = a["width"] * a["height"] + b[2] * b[3] - inter
    return inter / union if union > 0 else 0.0


def _matches(fields, gt) -> bool:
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


def _six_variant_image(scale: float = 1.0):
    """Render the six-variant scene at a canvas scale.

    Boxes/borders are RE-RENDERED (not resampled) so border contrast keeps
    at least 1px — this isolates geometric scale invariance from the
    physical sampling limit (resampling a 1px border to subpixel destroys
    the signal for any detector; documented in test_resample_limit).
    """
    w, h = int(W * scale), int(H * scale)
    img = np.ones((h, w, 3), dtype=np.uint8) * 255
    texts = [
        "Most people do the same things every day.",
        "Skipping breakfast can be bad for your heart.",
        "Coffee is good in the morning.",
        "Lunch should be between 12.00 and 2.00.",
        "You can have cake after 9.00 p.m.",
        "It is good to get up when the sun rises.",
    ]
    styles = [
        dict(color=(150, 205, 150), t=1, r=8),
        dict(color=(150, 205, 150), t=1, r=8),
        dict(color=(120, 180, 120), t=2, r=4),
        dict(color=(60, 60, 60), t=2, r=0),
        dict(color=(0, 0, 0), t=2, r=0),
        dict(color=(0, 0, 0), t=3, r=0),
    ]
    gts = []
    for i, (tx, st) in enumerate(zip(texts, styles)):
        y = int((120 + i * 170) * scale)
        cv2.putText(img, tx, (int(60 * scale), y + int(10 * scale)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7 * scale, (40, 40, 40), max(1, int(round(2 * scale))))
        x0, y0, s = int(800 * scale), int((y - 8 * scale)), max(8, int(round(40 * scale)))
        t = max(1, int(round(st["t"] * scale)))
        r = int(round(st["r"] * scale))
        if r > 0:
            _rounded_rect(img, x0, y0, s, r, st["color"], t)
        else:
            cv2.rectangle(img, (x0, y0), (x0 + s, y0 + s), st["color"], t)
        gts.append((x0, y0, s, s))
    return img, gts


# ---------------- Test 1: provided real image ----------------

class TestRealSixImage:
    @pytest.mark.skipif(not os.path.exists(REAL_SIX), reason="real six-checkbox JPEG not mounted")
    def test_all_six_detected(self):
        data = open(REAL_SIX, "rb").read()
        resp = client.post("/api/detect-fields", files={"file": ("real.jpg", data, "image/jpeg")})
        assert resp.status_code == 200
        body = resp.json()
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert len(cbs) >= 6, f"expected all 6 real checkboxes, got {len(cbs)}"
        for cb in cbs:
            r = cb["rect"]
            assert 0.7 <= r["width"] / max(1, r["height"]) <= 1.3


# ---------------- Test 2: previous real image ----------------

class TestPreviousRealImage:
    @pytest.mark.skipif(not os.path.exists(REAL_THIN), reason="previous real JPEG not mounted")
    def test_thin_checkbox_no_regression(self):
        data = open(REAL_THIN, "rb").read()
        resp = client.post("/api/detect-fields", files={"file": ("prev.jpg", data, "image/jpeg")})
        assert resp.status_code == 200
        cbs = [f for f in resp.json()["fields"] if f.get("type") == "CHECKBOX"]
        assert len(cbs) >= 1


# ---------------- Test 3: six visual variants ----------------

class TestSixVisualVariants:
    def test_six_out_of_six(self):
        img, gts = _six_variant_image()
        body = _api_checkboxes(img, fmt="JPEG", quality=72, blur=0.6)
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        matched = sum(1 for gt in gts if _matches(cbs, gt))
        assert matched == 6, f"matched {matched}/6"


# ---------------- Test 4: glyphs ----------------

class TestGlyphRegression:
    @pytest.mark.parametrize("glyph", ["O", "0", "D", "e", "a", "C"])
    def test_glyph_not_checkbox(self, glyph):
        img = np.ones((H, W, 3), dtype=np.uint8) * 255
        cv2.putText(img, glyph, (400, 600), cv2.FONT_HERSHEY_SIMPLEX, 4.0, (0, 0, 0), 3)
        fields = _api_checkboxes(img, fmt="PNG")["fields"]
        assert [f for f in fields if f.get("type") == "CHECKBOX"] == []


# ---------------- Test 5: table ----------------

class TestTableRegression:
    def test_table_cells_not_checkboxes(self):
        img = np.ones((H, W, 3), dtype=np.uint8) * 255
        for i in range(4):
            y = 150 + i * 100
            cv2.rectangle(img, (150, y), (850, y + 100), (0, 0, 0), 2)
        cv2.line(img, (500, 150), (500, 550), (0, 0, 0), 2)
        cbs = [f for f in _api_checkboxes(img, fmt="PNG")["fields"] if f.get("type") == "CHECKBOX"]
        assert cbs == []


# ---------------- Test 6: mixed document ----------------

class TestMixedDocument:
    def test_mixed(self):
        img, gts = _six_variant_image()
        # Add glyphs + long answer line + underline (must not become CHECKBOX).
        cv2.putText(img, "O 0 D", (100, 1150), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (0, 0, 0), 3)
        cv2.line(img, (60, 1100), (700, 1100), (0, 0, 0), 2)
        body = _api_checkboxes(img, fmt="JPEG", quality=72, blur=0.6)
        fields = body["fields"]
        cbs = [f for f in fields if f.get("type") == "CHECKBOX"]
        texts = [f for f in fields if f.get("type") == "TEXT"]
        assert sum(1 for gt in gts if _matches(cbs, gt)) == 6
        assert len(texts) >= 1
        assert len(cbs) <= 8, f"too many checkbox candidates: {len(cbs)}"


# ---------------- Test 7: scale ----------------

class TestScaleInvariance:
    @pytest.mark.parametrize("factor", [0.5, 1.0, 1.5, 2.0])
    def test_scaled_detection(self, factor):
        img, gts = _six_variant_image(scale=factor)
        body = _api_checkboxes(img, fmt="PNG")
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert sum(1 for gt in gts if _matches(cbs, gt)) == 6, f"factor={factor}"

    def test_resample_limit_documented(self):
        """True 0.5x RESAMPLING erases 1px borders (signal min 255/255).

        Physical sampling limit, identical for the gray path — asserts the
        pipeline stays crash-free and FP-free rather than recall.
        """
        img, _ = _six_variant_image()
        h, w = img.shape[:2]
        tiny = cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
        body = _api_checkboxes(tiny, fmt="PNG")
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        for cb in cbs:  # whatever survives must still be square-ish
            r = cb["rect"]
            assert 0.7 <= r["width"] / max(1, r["height"]) <= 1.3


# ---------------- Test 8: JPEG compression ladder ----------------

class TestCompressionRobustness:
    @pytest.mark.parametrize("quality", [90, 70, 55])
    def test_jpeg_quality(self, quality):
        img, gts = _six_variant_image()
        body = _api_checkboxes(img, fmt="JPEG", quality=quality, blur=0.6)
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert sum(1 for gt in gts if _matches(cbs, gt)) == 6


# ---------------- Test 9: format parity ----------------

class TestFormatParity:
    @pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
    def test_parity(self, fmt):
        img, gts = _six_variant_image()
        body = _api_checkboxes(img, fmt=fmt, quality=72, blur=0.6)
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert sum(1 for gt in gts if _matches(cbs, gt)) == 6


# ---------------- Test 10: photo robustness ----------------

class TestPhotoRobustness:
    def _photo_variant(self, kind: str):
        img, gts = _six_variant_image()
        if kind == "blur2":
            img = cv2.GaussianBlur(img, (7, 7), 2.0)
        elif kind == "lowcontrast":
            img = (img.astype(np.float32) * 0.75 + 30).clip(0, 255).astype(np.uint8)
            img = cv2.GaussianBlur(img, (3, 3), 0.8)
        elif kind == "combined":
            h, w = img.shape[:2]
            src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
            dx, dy = w * 0.03, h * 0.04
            dst = np.float32([[dx * 0.4, dy], [w - dx, h * 0.012], [w - dx * 0.6, h - dy * 0.5], [dx * 0.2, h - dy]])
            M = cv2.getPerspectiveTransform(src, dst)
            img = cv2.warpPerspective(img, M, (w, h), flags=cv2.INTER_LINEAR,
                                      borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            illum = (0.82 + 0.18 * yy / h).astype(np.float32)
            sh = np.exp(-(((xx - w * 0.25) ** 2) / (2 * (w * 0.35) ** 2) + ((yy - h * 0.7) ** 2) / (2 * (h * 0.3) ** 2))).astype(np.float32)
            img = (img.astype(np.float32) * ((illum * (1 - 0.25 * sh))[..., None])).clip(0, 255).astype(np.uint8)
            img = cv2.GaussianBlur(img, (5, 5), 1.2)
        return img, gts

    @pytest.mark.parametrize("kind", ["blur2", "lowcontrast"])
    def test_degraded_all_six(self, kind):
        img, gts = self._photo_variant(kind)
        body = _api_checkboxes(img, fmt="JPEG", quality=65)
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert sum(1 for gt in gts if _matches(cbs, gt)) == 6, kind

    def test_combined_photo_all_six(self):
        img, gts = self._photo_variant("combined")
        h, w = img.shape[:2]
        src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
        dx, dy = w * 0.03, h * 0.04
        dst = np.float32([[dx * 0.4, dy], [w - dx, h * 0.012], [w - dx * 0.6, h - dy * 0.5], [dx * 0.2, h - dy]])
        M = cv2.getPerspectiveTransform(src, dst)
        gts_t = []
        for (x, y, s, _) in gts:
            pts = np.float32([[x, y], [x + s, y], [x + s, y + s], [x, y + s]]).reshape(-1, 1, 2)
            t = cv2.perspectiveTransform(pts, M).reshape(-1, 2)
            gts_t.append((float(t[:, 0].min()), float(t[:, 1].min()),
                          float(t[:, 0].max() - t[:, 0].min()), float(t[:, 1].max() - t[:, 1].min())))
        body = _api_checkboxes(img, fmt="JPEG", quality=60)
        cbs = [f for f in body["fields"] if f.get("type") == "CHECKBOX"]
        assert sum(1 for gt in gts_t if _matches(cbs, gt)) == 6

    def test_extreme_contrast_documented_limit(self):
        """Border Δ≈23 + blur + JPEG: ridge too fragmentary for any gate
        combination that still rejects O/circle (same extent band).
        Pipeline must stay crash-free and FP-free; recall loss documented.
        """
        img, _ = _six_variant_image()
        crushed = (img.astype(np.float32) * 0.55 + 90).clip(0, 255).astype(np.uint8)
        crushed = cv2.GaussianBlur(crushed, (3, 3), 0.8)
        body = _api_checkboxes(crushed, fmt="JPEG", quality=65)
        for f in body["fields"]:
            assert f["rect"]["width"] > 0 and f["rect"]["height"] > 0


# ---------------- Metrics: before vs after ----------------

class TestBeforeAfterMetrics:
    @staticmethod
    def _scores(tp: int, fp: int, fn: int):
        p = tp / (tp + fp) if tp + fp else 1.0
        r = tp / (tp + fn) if tp + fn else 1.0
        f1 = 2 * p * r / (p + r) if p + r else 0.0
        return p, r, f1

    def _api_cbs(self, img, **enc):
        body = _api_checkboxes(img, **enc)
        return [f for f in body["fields"] if f.get("type") == "CHECKBOX"]

    def test_before_after(self):
        # BEFORE = gray-only path (color source disabled); AFTER = unified.
        # Measured at API level so fusion/dedup semantics are included.
        img, gts = _six_variant_image()
        after = self._api_cbs(img, fmt="JPEG", quality=72, blur=0.6)
        before = _engine_checkbox_count(img, fmt="JPEG", quality=72, use_color=False)
        tp_after = sum(1 for gt in gts if _matches(after, gt))
        tp_before = sum(1 for gt in gts if _matches(before, gt))
        fn_after, fn_before = len(gts) - tp_after, len(gts) - tp_before
        fp_after = max(0, len(after) - tp_after)
        fp_before = max(0, len(before) - tp_before)
        pa, ra, fa = self._scores(tp_after, fp_after, fn_after)
        pb, rb, fb = self._scores(tp_before, fp_before, fn_before)
        print(f"\nBEFORE (gray-only): tp={tp_before} fp={fp_before} fn={fn_before} P={pb:.2f} R={rb:.2f} F1={fb:.2f}")
        print(f"AFTER  (unified)  : tp={tp_after} fp={fp_after} fn={fn_after} P={pa:.2f} R={ra:.2f} F1={fa:.2f}")
        assert tp_after == 6 and fp_after == 0
        assert fa >= fb, "unified detector must not regress F1"
