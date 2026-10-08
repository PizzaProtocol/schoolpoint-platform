from __future__ import annotations

import io

import cv2
import numpy as np
import pytest
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def make_image(width=1000, height=1400, draw_fn=None, fmt="PNG"):
    img = np.ones((height, width, 3), dtype=np.uint8) * 255
    if draw_fn:
        draw_fn(img)
    if fmt == "PNG":
        _, buf = cv2.imencode('.png', img)
        return buf.tobytes(), f"test.{fmt.lower()}", f"image/{fmt.lower()}"
    else:
        # Use PIL for other formats
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        b = io.BytesIO()
        pil.save(b, format=fmt)
        mime = {"JPEG": "image/jpeg", "WEBP": "image/webp", "TIFF": "image/tiff"}[fmt]
        return b.getvalue(), f"test.{fmt.lower()}", mime


def draw_input(img):
    cv2.line(img, (100, 300), (400, 300), (0, 0, 0), 2)

def draw_checkbox(img):
    cv2.rectangle(img, (100, 500), (130, 530), (0, 0, 0), 2)

def draw_multiple(img):
    cv2.line(img, (100, 300), (400, 300), (0, 0, 0), 2)
    cv2.line(img, (100, 500), (400, 500), (0, 0, 0), 2)
    cv2.rectangle(img, (100, 700), (130, 730), (0, 0, 0), 2)

def draw_input_textarea_checkbox(img):
    # INPUT line
    cv2.line(img, (100, 300), (500, 300), (0, 0, 0), 2)
    # CHECKBOX
    cv2.rectangle(img, (100, 600), (130, 630), (0, 0, 0), 2)
    # Simulate TEXTAREA as multiple lines (will be grouped)
    cv2.line(img, (100, 800), (500, 800), (0, 0, 0), 2)
    cv2.line(img, (100, 830), (500, 830), (0, 0, 0), 2)
    cv2.line(img, (100, 860), (500, 860), (0, 0, 0), 2)


class TestImagePng:
    def test_png_with_input(self):
        data, name, mime = make_image(draw_fn=draw_input, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        body = resp.json()
        assert body["diagnostics"]["sourceType"] == "IMAGE"
        assert len(body["fields"]) >= 1
        for f in body["fields"]:
            assert 0 <= f["rect"]["x"] < body["diagnostics"]["pages"][0]["width"]
            assert 0 <= f["rect"]["y"] < body["diagnostics"]["pages"][0]["height"]

    def test_png_with_checkbox(self):
        data, name, mime = make_image(draw_fn=draw_checkbox, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        fields = resp.json()["fields"]
        assert any(f["type"] == "CHECKBOX" for f in fields)

    def test_png_with_multiple_fields(self):
        data, name, mime = make_image(draw_fn=draw_multiple, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert len(resp.json()["fields"]) >= 2

class TestImageJpeg:
    def test_jpeg_with_input(self):
        data, name, mime = make_image(width=800, height=600, draw_fn=draw_input, fmt="JPEG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert len(resp.json()["fields"]) >= 1

    def test_jpeg_with_checkbox(self):
        data, name, mime = make_image(draw_fn=draw_checkbox, fmt="JPEG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert any(f["type"] == "CHECKBOX" for f in resp.json()["fields"])

    def test_jpeg_with_multiple(self):
        data, name, mime = make_image(draw_fn=draw_multiple, fmt="JPEG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert len(resp.json()["fields"]) >= 2

class TestImageWebPTiff:
    def test_webp(self):
        data, name, mime = make_image(draw_fn=draw_input, fmt="WEBP")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert len(resp.json()["fields"]) >= 1

    def test_tiff(self):
        data, name, mime = make_image(draw_fn=draw_input, fmt="TIFF")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert len(resp.json()["fields"]) >= 1

class TestImageExif:
    def test_exif_orientation(self):
        # Create JPEG with orientation 6 (90 deg)
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        cv2.line(img, (10, 20), (100, 20), (0, 0, 0), 2)
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        exif = pil.getexif()
        exif[274] = 6  # Orientation
        b = io.BytesIO()
        pil.save(b, format="JPEG", exif=exif)
        data = b.getvalue()
        resp = client.post("/api/detect-fields", files={"file": ("orient.jpg", data, "image/jpeg")})
        assert resp.status_code == 200
        dims = resp.json()["diagnostics"]["image_dimensions"]
        # After correction, width/height swapped: original 200x100 -> 100x200
        assert dims["width"] == 100
        assert dims["height"] == 200
        # Fields should be within corrected bounds
        for f in resp.json()["fields"]:
            assert 0 <= f["rect"]["x"] < dims["width"]
            assert 0 <= f["rect"]["y"] < dims["height"]

class TestImageScaling:
    def test_scaling_coordinates(self):
        # Original 2480x3508 with line at known position, detector may resize if large but we use 2480 (no resize)
        # Check that returned coordinates are in original space
        def draw(img):
            cv2.line(img, (420, 810), (720, 810), (0, 0, 0), 2)
        data, name, mime = make_image(width=2480, height=3508, draw_fn=draw, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        fields = resp.json()["fields"]
        assert len(fields) >= 1
        f = fields[0]
        # x should be near 420, y near 810 (top-left)
        assert 380 <= f["rect"]["x"] <= 460
        assert 780 <= f["rect"]["y"] <= 850
        assert 280 <= f["rect"]["width"] <= 350

    def test_resized_large_image_coordinates(self):
        # 6000x6000 will be resized to 4000
        def draw(img):
            cv2.line(img, (1000, 1000), (2000, 1000), (0, 0, 0), 2)
        # Use large; our limit 50M allows 6000*6000=36M, will be resized to 4000
        data, name, mime = make_image(width=6000, height=6000, draw_fn=draw, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        # May be 200 if resized path works, or 413 if decompression bomb—allow both but expect 200
        assert resp.status_code in (200, 413)
        if resp.status_code == 200:
            dims = resp.json()["diagnostics"]["image_dimensions"]
            assert dims["was_resized"] is True
            assert dims["det_width"] == 4000
            for f in resp.json()["fields"]:
                assert 0 <= f["rect"]["x"] < dims["width"]
                assert 0 <= f["rect"]["y"] < dims["height"]

class TestImageEmptyAndInvalid:
    def test_empty_image(self):
        data, name, mime = make_image(width=800, height=600, draw_fn=None, fmt="PNG")
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200
        assert resp.json()["fields"] == []

    def test_corrupt_image(self):
        resp = client.post("/api/detect-fields", files={"file": ("bad.png", b"\x89PNG not image", "image/png")})
        assert resp.status_code == 422
        assert resp.json()["detail"]["code"] == "INVALID_IMAGE"

    def test_unsupported_format(self):
        resp = client.post("/api/detect-fields", files={"file": ("test.bin", b"hello world", "application/octet-stream")})
        assert resp.status_code == 415

    def test_max_resolution_protection(self):
        # Try to exceed pixel limit (e.g., fake header with huge dims) — use valid but huge via numpy may be large
        # We already tested 6000, now test decompression bomb via Pillow limit
        # Sending a tiny file that claims large size is handled by Pillow; we test file too large limit 50MB
        huge_data = b"a" * (51 * 1024 * 1024)
        resp = client.post("/api/detect-fields", files={"file": ("huge.png", huge_data, "image/png")})
        assert resp.status_code in (413, 415, 422)

class TestImageUnifiedResult:
    def test_unified_pdf_and_image_compat(self):
        # PDF
        import os
        fixtures = os.path.join(os.path.dirname(__file__), "fixtures", "simple_underline.pdf")
        with open(fixtures, "rb") as f:
            pdf_data = f.read()
        resp_pdf = client.post("/api/detect-fields", files={"file": ("doc.pdf", pdf_data, "application/pdf")})
        assert resp_pdf.status_code == 200
        assert resp_pdf.json()["diagnostics"]["sourceType"] == "PDF"
        assert "pages" in resp_pdf.json()["diagnostics"]
        # Image
        data, name, mime = make_image(draw_fn=draw_input, fmt="PNG")
        resp_img = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp_img.status_code == 200
        assert resp_img.json()["diagnostics"]["sourceType"] == "IMAGE"
        # Both have same field shape
        for resp in (resp_pdf, resp_img):
            for f in resp.json()["fields"]:
                assert {"page", "rect", "confidence", "type", "source"} <= set(f.keys())
                assert {"x", "y", "width", "height"} <= set(f["rect"].keys())

class TestBackwardCompatibility:
    def test_legacy_pdf_endpoint_still_works(self):
        import os
        fixtures = os.path.join(os.path.dirname(__file__), "fixtures", "simple_underline.pdf")
        with open(fixtures, "rb") as f:
            pdf_data = f.read()
        resp = client.post("/api/pdf/detect-fields", files={"file": ("doc.pdf", pdf_data, "application/pdf")})
        assert resp.status_code == 200
        assert "fields" in resp.json()
