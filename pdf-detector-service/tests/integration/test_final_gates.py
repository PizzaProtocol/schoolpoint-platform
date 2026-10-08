"""Final gates: hard kill-switch for micro-CHECKBOX on text pages + scan recall.

Kill-switch: on pages carrying native text, no CHECKBOX field may survive
when it is micro-sized (<12pt on any axis) or intersects a native word —
regardless of toggle state or which detector path produced it.

Scan recall: a scanned page (no native text) with a gray "Advice: _____"
answer line must yield a TEXT/LINEBLANK field covering the line.
"""
from __future__ import annotations

import io

import fitz
import numpy as np
import pytest
from PIL import Image, ImageDraw, ImageFont

from app.detector.config import DetectorConfig
from app.services.detector_service import DetectorService
from app.text.ocr_text_extractor import OcrTextExtractor

_SCALE = 150 / 72
_PAGE_W = 595.0
_PAGE_H = 842.0


class _NoopOcr:
    def recognize(self, image, language):
        return []


def _svc(scan_on: bool = True) -> DetectorService:
    svc = DetectorService(DetectorConfig(scan_aware_detection_enabled=scan_on))
    svc._document_text_service._ocr = OcrTextExtractor(engine=_NoopOcr())
    return svc


def _digital_text_with_micro_vector_squares() -> bytes:
    """Native text + 7pt vector squares overlapping the words.

    Simulates glyph-outline FPs that slip through the vector checkbox path:
    7pt*2.083~=14.6px passes the 10px anti-glyph size gate, so only the
    word-intersection guard (toggle on) or the final kill-switch (any
    toggle) can remove them.
    """
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_text((50, 100), "Situation Your morning water to", fontsize=12)
    # 7pt squares sitting on the text baseline area (inside word bboxes).
    p.draw_rect(fitz.Rect(55, 92, 62, 99))  # 7x7pt over "Situation"
    p.draw_rect(fitz.Rect(120, 92, 127, 99))  # 7x7pt over "Your"
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_advice_page(line_value: int = 150) -> bytes:
    """Scanned page (image-only, no native text) with gray 'Advice: _____'.
    """
    w_px = int(round(_PAGE_W * _SCALE))
    h_px = int(round(_PAGE_H * _SCALE))
    img = Image.new("L", (w_px, h_px), 245)
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default(size=36)
    except Exception:
        font = ImageFont.load_default()
    # "Advice:" label as dark pixels (top-left origin for PIL).
    label_top = int(round((100.0) * _SCALE))
    d.text((int(round(75.0 * _SCALE)), label_top), "Advice:", fill=30, font=font)
    # Gray answer line: y=140pt, x=150..400pt, ~2px thick.
    ly = int(round((_PAGE_H - 140.0) * _SCALE))
    lx0 = int(round(150.0 * _SCALE))
    lx1 = int(round(400.0 * _SCALE))
    d.rectangle([lx0, ly, lx1, ly + 2], fill=line_value)
    png = io.BytesIO()
    img.save(png, format="PNG")
    doc = fitz.open()
    p = doc.new_page(width=_PAGE_W, height=_PAGE_H)
    p.insert_image(p.rect, stream=png.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


class TestKillSwitch:
    @pytest.mark.parametrize("scan_on", [True, False])
    def test_no_micro_checkbox_on_text_pages(self, scan_on):
        fields, _ = _svc(scan_on).detect_all(
            _digital_text_with_micro_vector_squares()
        )
        checkboxes = [f for f in fields if f.get("type") == "CHECKBOX"]
        assert checkboxes == []

    def test_kill_switch_fires_when_earlier_guards_are_off(self):
        # Scan toggle off -> shared TextLayer absent -> the anti-glyph word
        # guard is blind and the leak reaches the final switch, which must
        # drop both 7pt squares via the micro rule.
        _, diag = _svc(False).detect_all(_digital_text_with_micro_vector_squares())
        assert diag.get("kill_switch_dropped", 0) >= 2
        assert diag.get("kill_switch_micro", 0) >= 2

    def test_real_size_vector_checkbox_free_of_text_survives(self):
        from tests.unit.test_checkbox_digital_gate import (
            _digital_vector_checkbox_pdf,
        )

        fields, _ = _svc().detect_all(_digital_vector_checkbox_pdf())
        assert [f for f in fields if f.get("type") == "CHECKBOX"], (
            "free-standing 15pt vector checkbox must survive the kill-switch"
        )


class TestScanRecall:
    @pytest.mark.parametrize("line_value", [150, 200])
    def test_gray_advice_line_recovered(self, line_value):
        fields, diag = _svc().detect_all(_scanned_advice_page(line_value))
        texts = [f for f in fields if f.get("type") == "TEXT"]
        # The 150..400pt answer line must be covered by a TEXT field.
        covering = [
            f
            for f in texts
            if f["page"] == 0
            and f["rect"]["x"] <= 160.0
            and f["rect"]["x"] + f["rect"]["width"] >= 390.0
        ]
        assert covering, (
            f"gray Advice line not recovered; TEXT fields: "
            f"{[(f['source'], f['rect']) for f in texts]}; "
            f"scan diag: text={diag.get('scan_text')} "
            f"preprocessed={diag.get('scan_preprocessed_pages')}"
        )
