"""Regression suite for improved grayscale checkbox raster path.

Covers the task requirements:
- thin/pale borders recovered via dual binarization (adaptive + Otsu);
- broken borders bridged by CLOSE-only morphology (no OPEN erasure);
- square aspect + scale-aware area gates;
- hierarchy: child holes skipped, filled areas rejected via interior density;
- debug mode: rejection counters + visualization overlay.
"""
from __future__ import annotations

import cv2
import numpy as np

from app.detector.config import DetectorConfig
from app.detectors.checkbox_detector import (
    CheckboxDetector,
    render_checkbox_debug,
)


def _page_dims(gray: np.ndarray, cfg: DetectorConfig) -> tuple[float, float]:
    h, w = gray.shape[:2]
    return w / cfg.scale, h / cfg.scale


def _detect(gray: np.ndarray, cfg: DetectorConfig | None = None):
    cfg = cfg or DetectorConfig()
    det = CheckboxDetector(cfg)
    pw, ph = _page_dims(gray, cfg)
    return det._raster_page_candidates(gray, 0, pw, ph)


def _detect_debug(gray: np.ndarray, cfg: DetectorConfig | None = None):
    cfg = cfg or DetectorConfig()
    det = CheckboxDetector(cfg)
    pw, ph = _page_dims(gray, cfg)
    return det._raster_page_candidates_with_debug(gray, 0, pw, ph)


def _blank(size: int = 400) -> np.ndarray:
    return np.ones((size, size), dtype=np.uint8) * 255


class TestThinPaleBorders:
    def test_thin_1px_black_box_detected(self):
        img = _blank()
        cv2.rectangle(img, (100, 100), (140, 140), 0, 1)
        cands = _detect(img)
        assert len(cands) == 1, f"expected 1, got {len(cands)}"
        r = cands[0].rect
        assert 0.7 <= r.width / r.height <= 1.3

    def test_pale_gray_box_detected_via_otsu_fallback(self):
        img = _blank()
        # Pale gray border (190) on white — weak adaptive response, Otsu catches it.
        cv2.rectangle(img, (100, 100), (140, 140), 190, 2)
        cands = _detect(img)
        assert len(cands) == 1, f"pale box missed: {len(cands)}"

    def test_otsu_fallback_can_be_disabled(self):
        img = _blank()
        cv2.rectangle(img, (100, 100), (140, 140), 190, 2)
        cfg_off = DetectorConfig(checkbox_enable_otsu_fallback=False)
        cands_off, debug_off = _detect_debug(img, cfg_off)
        cands_on, _ = _detect_debug(img)
        # Fallback must not reduce recall on this fixture.
        assert len(cands_on) >= len(cands_off)
        pass_names = [p["name"] for p in debug_off["passes"]]
        assert pass_names == ["adaptive"]


class TestBrokenBorders:
    def test_gap_bridged_by_close(self):
        img = _blank()
        # Square with a 2px gap in the middle of the top edge.
        x0, y0, s = 100, 100, 40
        cv2.line(img, (x0, y0), (x0 + 18, y0), 0, 2)
        cv2.line(img, (x0 + 22, y0), (x0 + s, y0), 0, 2)
        cv2.line(img, (x0 + s, y0), (x0 + s, y0 + s), 0, 2)
        cv2.line(img, (x0 + s, y0 + s), (x0, y0 + s), 0, 2)
        cv2.line(img, (x0, y0 + s), (x0, y0), 0, 2)
        cands = _detect(img)
        assert len(cands) == 1, f"broken border missed: {len(cands)}"


class TestHierarchy:
    def test_filled_square_rejected(self):
        img = _blank()
        cv2.rectangle(img, (100, 100), (140, 140), 0, -1)
        cands, debug = _detect_debug(img)
        assert cands == []
        assert int(debug["rejected"].get("filled_interior", 0)) >= 1

    def test_child_hole_not_double_counted(self):
        img = _blank()
        cv2.rectangle(img, (100, 100), (150, 150), 0, 2)
        cands, debug = _detect_debug(img)
        assert len(cands) == 1, f"expected single box, got {len(cands)}"
        assert cands[0].metadata.get("hollow_class") in ("HOLLOW", "FRAGMENT")
        # Inner hole contours must be classified, never emitted.
        assert int(debug["rejected"].get("hierarchy_child_hole", 0)) >= 1

    def test_circle_not_checkbox(self):
        img = _blank()
        cv2.circle(img, (200, 200), 25, 0, 2)
        cands = _detect(img)
        assert cands == []


class TestGlyphCavityRejection:
    """Letter cavities (o/e/a inner holes, ~5-9pt) must not become checkboxes.

    Root cause: PDF raster path had no small-box glyph filter (IMAGE branch
    filters via _is_image_small_box_fp; PDF detect() did not). The shared
    small hollow-quad gate (<10pt requires child hole + quad + rect>=0.85)
    now rejects them in both branches.
    """

    def test_small_glyph_ring_rejected(self):
        img = _blank()
        # Glyph-like 'o': small ring, outer ~16px (~7.7pt < 10pt), thick stroke.
        cv2.circle(img, (200, 200), 8, 0, 3)
        cands, debug = _detect_debug(img)
        assert cands == []
        # Rejected by glyph/ring gates (small_box_glyph, filled_interior or
        # too_many_vertices depending on rasterization) — never emitted.
        assert sum(int(v) for v in debug["rejected"].values()) >= 1

    def test_small_solid_glyph_block_rejected_as_glyph(self):
        img = _blank()
        # Solid small square (~7pt, quad, no child hole): deterministic
        # small_box_glyph hit — glyph blobs lack the hollow signature.
        cv2.rectangle(img, (200, 200), (215, 215), 0, -1)
        cands, debug = _detect_debug(img)
        assert cands == []
        assert int(debug["rejected"].get("small_box_glyph", 0)) >= 1

    def test_small_glyph_ring_rejected_both_passes(self):
        # Otsu fallback must not resurrect the glyph ring as FRAGMENT.
        img = _blank()
        cv2.circle(img, (200, 200), 8, 0, 3)
        cands = _detect(img)
        assert cands == []

    def test_small_real_checkbox_still_detected(self):
        img = _blank()
        # Real small checkbox: 8.2pt hollow square (17px @150dpi) with child hole.
        cv2.rectangle(img, (100, 100), (117, 117), 0, 2)
        cands = _detect(img)
        assert len(cands) == 1, f"small real checkbox lost: {len(cands)}"
        assert cands[0].metadata.get("hollow_class") == "HOLLOW"

    def test_tiny_square_line_candidate_rejected_in_geometry(self):
        """geometry.extract_candidates drops h<12px near-square contours."""
        import numpy as np

        from app.detector.geometry import extract_candidates

        mask = np.zeros((200, 600), dtype=np.uint8)
        # Glyph cavity: 10x10px square (aspect 1.0, h<12).
        cv2.rectangle(mask, (50, 50), (60, 60), 255, -1)
        # Real line: 200x4px (aspect 50).
        cv2.rectangle(mask, (50, 120), (250, 124), 255, -1)
        cands = extract_candidates(
            mask,
            np.zeros_like(mask),
            scale=150 / 72.0,
            page_w_pt=600 / (150 / 72.0),
            page_h_pt=200 / (150 / 72.0),
            min_length_pt=30.0,
            max_width_ratio=0.95,
            min_aspect_ratio=6.0,
            margin_ratio=0.0,
        )
        assert len(cands) == 1, f"expected only the line, got {cands}"
        assert cands[0]["wpx"] == 201


class TestDebugMode:
    def test_debug_counters_and_overlay(self):
        img = _blank()
        cv2.rectangle(img, (100, 100), (140, 140), 0, 2)
        # Speckle noise far from the box — must be counted as rejected.
        img[300, 300] = 0
        cands, debug = _detect_debug(img)
        assert len(cands) == 1
        assert "passes" in debug and len(debug["passes"]) >= 1
        assert isinstance(debug["rejected"], dict)
        assert len(debug["candidates"]) == 1
        overlay = render_checkbox_debug(img, debug)
        assert overlay.shape == (img.shape[0], img.shape[1], 3)

    def test_config_debug_flag_validates(self):
        cfg = DetectorConfig(checkbox_debug=True)
        assert cfg.checkbox_debug is True
