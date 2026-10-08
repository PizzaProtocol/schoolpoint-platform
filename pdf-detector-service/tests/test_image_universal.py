"""Universal IMAGE detection regression matrix.

Covers TEXT / CHECKBOX / FALSE-POSITIVE / MIXED / FORMAT categories with
purely geometric synthetic fixtures (no document-specific content, no
filename/coordinate/text hacks). Guards the IMAGE-only pipeline in
app/services/image_detection.py; PDF behavior is asserted unchanged by
the existing PDF regression suites (not duplicated here).
"""
from __future__ import annotations

import io

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.services.image_detection import (
    _is_image_small_box_fp,
    _is_text_contained_in_checkbox,
)
from app.services.image_preprocessing import validate_and_decode_image
from app.services.image_detection import ImageDetectionEngine
from app.services.image_preprocessing import preprocess_for_detection

client = TestClient(app)

W, H = 1000, 1300


def _encode(img: np.ndarray, fmt: str = "PNG") -> tuple[bytes, str, str]:
    if fmt == "PNG":
        _, buf = cv2.imencode(".png", img)
        return buf.tobytes(), "test.png", "image/png"
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    b = io.BytesIO()
    pil.save(b, format=fmt)
    mime = {"JPEG": "image/jpeg", "WEBP": "image/webp"}[fmt]
    return b.getvalue(), f"test.{fmt.lower()}", mime


def _blank_canvas(w: int = W, h: int = H) -> np.ndarray:
    return np.ones((h, w, 3), dtype=np.uint8) * 255


def _detect(img: np.ndarray, fmt: str = "PNG"):
    data, name, mime = _encode(img, fmt)
    resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["diagnostics"]["sourceType"] == "IMAGE"
    return body["fields"], body["diagnostics"]


def _engine_fields(img_gray_det_input: np.ndarray):
    """Direct engine run (pre-fusion) for precise assertions."""
    data, _, _ = _encode(img_gray_det_input, "PNG")
    dec = validate_and_decode_image(data, "image/png")
    gray_det = preprocess_for_detection(dec.gray_det)
    eng = ImageDetectionEngine()
    pages = eng.image_to_pages(
        dec.gray_original, gray_det, dec.orig_width, dec.orig_height,
        dec.det_width, dec.det_height, dec.was_resized, dec.mime,
        photo_transform=dec.photo_transform, photo_diag=dec.photo_diagnostics,
    )
    return eng.detect_on_pages(pages)


# ---------------- TEXT ----------------

class TestUniversalText:
    def test_long_answer_line_detected(self):
        img = _blank_canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        fields, _ = _detect(img)
        texts = [f for f in fields if f["type"] == "TEXT"]
        assert len(texts) >= 1
        # Line maps back near drawn position (tolerance for input-height box)
        assert any(abs(f["rect"]["x"] - 100) < 8 and abs(f["rect"]["width"] - 800) < 40 for f in texts)

    def test_short_answer_line_detected(self):
        img = _blank_canvas()
        cv2.line(img, (100, 400), (300, 400), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)

    def test_multiple_stacked_lines(self):
        img = _blank_canvas()
        for y in (400, 460, 520):
            cv2.line(img, (100, y), (900, y), (0, 0, 0), 2)
        fields, diag = _detect(img)
        texts = [f for f in fields if f["type"] == "TEXT"]
        # Existing logical-grouping rule may merge a regular stack into one
        # logical answer area; what matters is that lines are found (no FN).
        assert len(texts) >= 1

    def test_line_with_question_text_context(self):
        img = _blank_canvas()
        cv2.putText(img, "What is the main idea?", (100, 200), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)


# ---------------- CHECKBOX ----------------

class TestUniversalCheckbox:
    def test_empty_square_detected(self):
        img = _blank_canvas()
        cv2.rectangle(img, (100, 300), (135, 335), (0, 0, 0), 2)
        fields, _ = _detect(img)
        cbs = [f for f in fields if f["type"] == "CHECKBOX"]
        assert len(cbs) >= 1
        cb = cbs[0]
        # Square geometry preserved, small (not capturing neighbours)
        assert abs(cb["rect"]["width"] - cb["rect"]["height"]) < max(12, 0.3 * cb["rect"]["width"])
        assert cb["rect"]["width"] < 120

    def test_checkbox_next_to_text_captures_only_square(self):
        img = _blank_canvas()
        cv2.rectangle(img, (100, 300), (135, 335), (0, 0, 0), 2)
        cv2.putText(img, "True", (160, 330), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        fields, _ = _detect(img)
        cbs = [f for f in fields if f["type"] == "CHECKBOX"]
        assert len(cbs) >= 1
        for cb in cbs:
            # Must not stretch over the neighbouring word (x+w well before text end)
            assert cb["rect"]["x"] + cb["rect"]["width"] < 300

    def test_multiple_checkboxes(self):
        img = _blank_canvas()
        cv2.rectangle(img, (100, 300), (135, 335), (0, 0, 0), 2)
        cv2.rectangle(img, (100, 420), (135, 455), (0, 0, 0), 2)
        fields, _ = _detect(img)
        cbs = [f for f in fields if f["type"] == "CHECKBOX"]
        assert len(cbs) >= 2


# ---------------- FALSE POSITIVES ----------------

class TestUniversalFalsePositives:
    def test_plain_text_yields_no_fields(self):
        img = _blank_canvas()
        cv2.putText(img, "What are the benefits of going to bed early?", (60, 300), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        cv2.putText(img, "Are these sentences true or false?", (60, 360), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert fields == []

    def test_letter_o_and_digit_zero_are_not_checkboxes(self):
        img = _blank_canvas()
        cv2.putText(img, "O 0 D", (100, 400), cv2.FONT_HERSHEY_SIMPLEX, 3.0, (0, 0, 0), 3)
        fields, _ = _detect(img)
        assert not any(f["type"] == "CHECKBOX" for f in fields)

    def test_full_width_decorative_rule_is_not_field(self):
        img = _blank_canvas()
        cv2.line(img, (5, 600), (W - 5, 600), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert [f for f in fields if f["type"] == "TEXT"] == []


# ---------------- MIXED ----------------

class TestUniversalMixed:
    def test_mixed_worksheet(self):
        img = _blank_canvas()
        cv2.putText(img, "Choose:", (100, 150), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.rectangle(img, (100, 250), (135, 285), (0, 0, 0), 2)
        cv2.putText(img, "True", (160, 280), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.rectangle(img, (100, 330), (135, 365), (0, 0, 0), 2)
        cv2.putText(img, "False", (160, 360), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.putText(img, "Explain:", (100, 500), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.line(img, (100, 600), (900, 600), (0, 0, 0), 2)
        fields, _ = _detect(img)
        types = {f["type"] for f in fields}
        assert "CHECKBOX" in types and "TEXT" in types
        assert sum(1 for f in fields if f["type"] == "CHECKBOX") >= 2
        assert sum(1 for f in fields if f["type"] == "TEXT") >= 1


# ---------------- FORMATS ----------------

class TestUniversalFormats:
    @pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
    def test_answer_line_across_formats(self, fmt):
        img = _blank_canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        cv2.rectangle(img, (100, 600), (135, 635), (0, 0, 0), 2)
        fields, diag = _detect(img, fmt=fmt)
        assert any(f["type"] == "TEXT" for f in fields)
        assert any(f["type"] == "CHECKBOX" for f in fields)
        for f in fields:
            assert 0 <= f["rect"]["x"] < diag["pages"][0]["width"]
            assert 0 <= f["rect"]["y"] < diag["pages"][0]["height"]


# ---------------- UNIT: predicates ----------------

class TestUniversalPredicates:
    def test_small_box_predicate(self):
        class R:
            def __init__(self, w, h):
                self.width, self.height = w, h

        class C:
            def __init__(self, w, h, meta):
                self.rect = R(w, h)
                self.metadata = meta

        glyph = C(5.76, 5.76, {"approx_vertices": 8, "rectangularity": 0.757, "has_child": True})
        assert _is_image_small_box_fp(glyph) is True
        real = C(15.84, 15.84, {"approx_vertices": 4, "rectangularity": 0.938, "has_child": True})
        assert _is_image_small_box_fp(real) is False
        big = C(20.0, 20.0, {"approx_vertices": 8, "rectangularity": 0.6, "has_child": False})
        assert _is_image_small_box_fp(big) is False

    def test_text_in_checkbox_conflict(self):
        cb = {"x": 50.0, "y": 50.0, "width": 16.0, "height": 16.0}
        inside = {"x": 52.0, "y": 52.0, "width": 12.0, "height": 1.5}
        outside = {"x": 100.0, "y": 50.0, "width": 200.0, "height": 13.0}
        assert _is_text_contained_in_checkbox(inside, cb) is True
        assert _is_text_contained_in_checkbox(outside, cb) is False
