"""Stage 4: production IMAGE TEXT_FIELD (line-blank) detector regression.

Deterministic synthetic coverage for LineBlankImageFieldDetector + its IMAGE
pipeline integration. No fixture-specific coordinates, no document knowledge:
all drawings are parameterized geometry on blank canvases.

Stage 4.2 (GAP-1): two-sided edge-context classes — filled-panel boundaries
must reject, asymmetric valid blanks (tint/text on ONE side) must stay.
"""
from __future__ import annotations

import io
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.detectors.image.text_field_detector import LineBlankImageFieldDetector
from app.main import app
from app.services.image_detection import ImageDetectionEngine
from app.services.image_preprocessing import (
    preprocess_for_detection,
    validate_and_decode_image,
)

client = TestClient(app)

W, H = 1000, 1300


# ----------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------
def _encode(img: np.ndarray, fmt: str = "PNG", quality: int = 75) -> tuple[bytes, str, str]:
    if fmt == "PNG":
        _, buf = cv2.imencode(".png", img)
        return buf.tobytes(), "test.png", "image/png"
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    b = io.BytesIO()
    pil.save(b, format=fmt, quality=quality)
    mime = {"JPEG": "image/jpeg", "WEBP": "image/webp"}[fmt]
    return b.getvalue(), f"test.{fmt.lower()}", mime


def _canvas(w: int = W, h: int = H) -> np.ndarray:
    return np.ones((h, w, 3), dtype=np.uint8) * 255


def _detect(img: np.ndarray, fmt: str = "PNG"):
    data, name, mime = _encode(img, fmt)
    resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["diagnostics"]["sourceType"] == "IMAGE"
    return body["fields"], body["diagnostics"]


def _provider_cands(img: np.ndarray):
    """Run ONLY the new provider on a decoded image (isolation)."""
    data, _, _ = _encode(img, "PNG")
    dec = validate_and_decode_image(data, "image/png")
    gray_det = preprocess_for_detection(dec.gray_det)
    eng = ImageDetectionEngine()
    pages = eng.image_to_pages(
        dec.gray_original, gray_det, dec.orig_width, dec.orig_height,
        dec.det_width, dec.det_height, dec.was_resized, dec.mime,
        photo_transform=dec.photo_transform, photo_diag=dec.photo_diagnostics,
    )
    det = LineBlankImageFieldDetector()
    cands, stats = det.detect_with_diagnostics(pages[0])
    return cands, stats, pages[0]


def _texts(fields):
    return [f for f in fields if f["type"] == "TEXT"]


# ----------------------------------------------------------------------
# Positive: solid / dashed / fragmented / underscore / dotted
# ----------------------------------------------------------------------
class TestLineBlankPositive:
    def test_solid_line_provider(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        cands, stats, _ = _provider_cands(img)
        assert len(cands) >= 1
        for c in cands:
            assert c.candidateType == "HORIZONTAL_LINE"
            assert c.sources == ["LINEBLANK"]
            assert 0.5 <= c.confidence <= 1.0

    def test_solid_line_api_coordinates(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        fields, diag = _detect(img)
        texts = _texts(fields)
        assert len(texts) >= 1
        assert any(abs(f["rect"]["x"] - 100) < 10 and abs(f["rect"]["width"] - 800) < 50 for f in texts)
        for f in texts:
            assert 0 <= f["rect"]["x"] < diag["pages"][0]["width"]
            assert 0 <= f["rect"]["y"] < diag["pages"][0]["height"]

    def test_short_solid_blank(self):
        img = _canvas()
        cv2.line(img, (100, 400), (320, 400), (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_underscore_run_next_to_text(self):
        img = _canvas()
        cv2.putText(img, "Answer:", (100, 408), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.line(img, (330, 400), (700, 400), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)

    def test_fragmented_line_single_candidate(self):
        img = _canvas()
        x = 100
        for _ in range(5):
            cv2.line(img, (x, 400), (x + 60, 400), (0, 0, 0), 2)
            x += 75  # 15px gaps
        cands, _, _ = _provider_cands(img)
        assert len(cands) == 1
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)

    def test_dashed_line(self):
        img = _canvas()
        x = 100
        for _ in range(8):
            cv2.line(img, (x, 500), (x + 40, 500), (0, 0, 0), 2)
            x += 60  # 20px gaps
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_dotted_blank_with_text_context(self):
        img = _canvas()
        cv2.putText(img, "Name:", (100, 300), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        for x in range(100, 700, 9):
            cv2.circle(img, (x, 400), 2, (0, 0, 0), -1)
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)

    def test_slightly_rotated_line(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 414), (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_low_contrast_line(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (150, 150, 150), 2)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_jpeg_artifacts(self):
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        data, name, mime = _encode(img, "JPEG", quality=60)
        resp = client.post("/api/detect-fields", files={"file": (name, data, mime)})
        assert resp.status_code == 200, resp.text
        assert any(f["type"] == "TEXT" for f in resp.json()["fields"])


# ----------------------------------------------------------------------
# Negative: glyphs / text / math / table / border / decorative
# ----------------------------------------------------------------------
class TestLineBlankNegative:
    def test_plain_text_no_fields(self):
        img = _canvas()
        cv2.putText(img, "What are the benefits of going to bed early?", (60, 300),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        cv2.putText(img, "Are these sentences true or false?", (60, 360),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert fields == []

    def test_plain_text_small_scale_no_fields(self):
        img = _canvas()
        cv2.putText(img, "What are the benefits of going to bed early?", (60, 300),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        cv2.putText(img, "Are these sentences true or false?", (60, 360),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
        small = cv2.resize(img, (500, 650), interpolation=cv2.INTER_LINEAR)
        fields, _ = _detect(small)
        assert fields == []

    def test_provider_plain_text_empty(self):
        img = _canvas()
        cv2.putText(img, "Hello Answer Name 2026", (60, 400),
                    cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_math_content_no_text_field(self):
        img = _canvas()
        cv2.putText(img, "x - y = 5", (100, 400), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_table_grid_no_text_field(self):
        img = _canvas()
        cv2.rectangle(img, (100, 200), (900, 600), (0, 0, 0), 2)
        cv2.line(img, (500, 200), (500, 600), (0, 0, 0), 2)
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_page_border_no_text_field(self):
        img = _canvas()
        cv2.rectangle(img, (5, 5), (W - 5, H - 5), (0, 0, 0), 3)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_decorative_full_width_rule_no_field(self):
        img = _canvas()
        cv2.line(img, (5, 600), (W - 5, 600), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert [f for f in fields if f["type"] == "TEXT"] == []


# ----------------------------------------------------------------------
# Scale invariance / dedup / contract
# ----------------------------------------------------------------------
class TestLineBlankScaleAndContract:
    @pytest.mark.parametrize("factor", [0.5, 1.0, 1.5, 2.0])
    def test_scale_invariance(self, factor):
        base = _canvas()
        cv2.line(base, (100, 400), (900, 400), (0, 0, 0), 2)
        nw, nh = int(W * factor), int(H * factor)
        img = cv2.resize(base, (nw, nh), interpolation=cv2.INTER_LINEAR)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1
        # Relative geometry stable across scales (tolerance 10% of width).
        c = max(cands, key=lambda c: c.rect.width)
        scale = 150.0 / 72.0
        det_w = nw  # no resize under 4000px for these sizes... (2x=2000 ok)
        rel_x = (c.rect.x * scale) / det_w
        rel_w = (c.rect.width * scale) / det_w
        assert abs(rel_x - 0.10) < 0.05
        assert abs(rel_w - 0.80) < 0.10

    def test_no_duplicate_with_existing_detectors(self):
        """One physical line -> one final TEXT field (IoU dedup, no double count)."""
        img = _canvas()
        cv2.line(img, (100, 400), (900, 400), (0, 0, 0), 2)
        fields, _ = _detect(img)
        texts = _texts(fields)
        assert len(texts) == 1

    def test_never_raises_on_garbage(self):
        det = LineBlankImageFieldDetector()
        assert det.detect(None) == []
        cands, stats = det.detect_with_diagnostics(None)
        assert cands == [] and stats["LINEBLANK"] == 0

    def test_protocol_reuse(self):
        from app.detectors.image.base import ImageFieldDetector
        assert isinstance(LineBlankImageFieldDetector(), ImageFieldDetector)
        assert LineBlankImageFieldDetector.provider_id == "lineblank"


# ----------------------------------------------------------------------
# Stage 4.2 (GAP-1): two-sided edge context.
#
# Flat tints are drawn in neutral light gray (no color knowledge in the
# detector — grayscale only). Panel boundaries (tint on BOTH sides, possibly
# via a narrow white gutter) must reject; asymmetric valid blanks (tint or
# text on ONE side, paper on the other) must stay.
# ----------------------------------------------------------------------
TINT_A = (235, 235, 235)
TINT_B = (245, 245, 245)
INK = (40, 40, 40)


def _panel_pair(img: np.ndarray, gutter: int = 20) -> None:
    """Two stacked flat panels separated by a white gutter + dark edges."""
    cv2.rectangle(img, (100, 200), (900, 380), TINT_A, -1)
    cv2.line(img, (100, 380), (900, 380), INK, 2)
    cv2.rectangle(img, (100, 380 + gutter), (900, 560 + gutter), TINT_B, -1)
    cv2.line(img, (100, 380 + gutter), (900, 380 + gutter), INK, 2)


class TestPanelEdgeRejection:
    def test_filled_rectangle_bottom_border_rejected(self):
        img = _canvas()
        cv2.rectangle(img, (100, 200), (900, 380), TINT_A, -1)
        cv2.line(img, (100, 380), (900, 380), INK, 2)
        cv2.rectangle(img, (100, 400), (900, 580), TINT_B, -1)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_filled_rectangle_top_border_rejected(self):
        img = _canvas()
        cv2.rectangle(img, (100, 200), (900, 380), TINT_A, -1)
        cv2.line(img, (100, 200), (900, 200), INK, 2)
        cv2.rectangle(img, (100, 120), (900, 180), TINT_B, -1)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_full_width_panel_edge_rejected_api(self):
        img = _canvas()
        cv2.rectangle(img, (45, 200), (955, 360), TINT_A, -1)
        cv2.line(img, (45, 360), (955, 360), INK, 2)
        cv2.rectangle(img, (45, 385), (955, 545), TINT_B, -1)
        fields, _ = _detect(img)
        assert [f for f in fields if f["type"] == "TEXT"] == []

    def test_shared_panel_border_no_gutter_rejected(self):
        img = _canvas()
        cv2.rectangle(img, (100, 200), (900, 400), TINT_A, -1)
        cv2.rectangle(img, (100, 402), (900, 600), TINT_B, -1)
        cv2.line(img, (100, 401), (900, 401), INK, 2)
        cands, _, _ = _provider_cands(img)
        assert cands == []

    def test_decorative_separator_filled_both_sides_rejected(self):
        img = _canvas()
        cv2.rectangle(img, (100, 280), (900, 398), TINT_A, -1)
        cv2.rectangle(img, (100, 402), (900, 520), TINT_B, -1)
        cv2.line(img, (100, 400), (900, 400), INK, 2)
        # Tints directly adjacent on both sides (no gutter): a structural
        # separator between two filled bands, not an answer blank.
        cands, _, _ = _provider_cands(img)
        assert cands == []


class TestAsymmetricBlanksKept:
    def test_highlight_bar_above_blank_kept(self):
        """Tint directly above (highlight), open paper below → valid blank."""
        img = _canvas()
        cv2.rectangle(img, (100, 300), (500, 340), (200, 200, 200), -1)
        cv2.line(img, (100, 360), (700, 360), (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_blank_above_text_below_kept(self):
        img = _canvas()
        cv2.line(img, (100, 360), (700, 360), (0, 0, 0), 2)
        cv2.putText(img, "Question text", (100, 430), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cands, _, _ = _provider_cands(img)
        assert len(cands) >= 1

    def test_text_above_blank_below_kept(self):
        img = _canvas()
        cv2.putText(img, "Name:", (100, 330), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2)
        cv2.line(img, (100, 380), (700, 380), (0, 0, 0), 2)
        fields, _ = _detect(img)
        assert any(f["type"] == "TEXT" for f in fields)

    def test_panel_pair_yields_no_text_api(self):
        """End-to-end: stacked tinted panels contribute zero TEXT fields."""
        img = _canvas()
        _panel_pair(img)
        fields, _ = _detect(img)
        assert [f for f in fields if f["type"] == "TEXT"] == []


HARD_NEGATIVE = Path(__file__).resolve().parents[1] / "page_0_debug.png"


class TestRealHardNegative:
    @pytest.mark.parametrize("factor", [0.5, 1.0, 1.5, 2.0])
    def test_page_0_debug_no_text_fields(self, factor):
        """Real worksheet hard negative: 0 blanks expected at all scales."""
        if not HARD_NEGATIVE.is_file():
            pytest.skip("real hard-negative fixture absent")
        data = HARD_NEGATIVE.read_bytes()
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        assert img is not None
        if factor != 1.0:
            h, w = img.shape[:2]
            img = cv2.resize(img, (int(w * factor), int(h * factor)), interpolation=cv2.INTER_LINEAR)
        fields, diag = _detect(img)
        assert [f for f in fields if f["type"] == "TEXT"] == []
        assert [f for f in fields if f["type"] == "CHECKBOX"] == []
