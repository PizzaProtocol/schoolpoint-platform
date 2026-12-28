"""E4.3 — Bracket blank detector: paired `(   )` / `[   ]` answer slots.

Pure TextLayer/rawdict heuristic, independent of TextContextDetector's
parenthesized-number gate. Only brackets whose interior consists exclusively
of whitespace/underscore/dot characters and spans a sufficient input width
are accepted; ordinary references, years, letters and citations are rejected.
"""
from __future__ import annotations

import math
from typing import Any

import fitz

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect

_ALLOWED_INTERIOR = frozenset(" \t\u00a0_.·…")
_REQUIRED_BLANK_CHAR = frozenset("_\u00a0 .·…")


def _parse_chars(rawdict: dict[str, Any]) -> list[list[tuple[str, float, float, float, float]]]:
    """Return per-line lists of (char, x0, y0, x1, y1) in top-left points."""
    lines: list[list[tuple[str, float, float, float, float]]] = []
    for block in rawdict.get("blocks", []) or []:
        if not isinstance(block, dict) or block.get("type") != 0:
            continue
        for line in block.get("lines", []) or []:
            chars: list[tuple[str, float, float, float, float]] = []
            for span in line.get("spans", []) or []:
                if not isinstance(span, dict):
                    continue
                for ch in span.get("chars", []) or []:
                    if not isinstance(ch, dict):
                        continue
                    c = ch.get("c", "")
                    bbox = ch.get("bbox")
                    if not isinstance(c, str) or not c:
                        continue
                    if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                        continue
                    try:
                        x0, y0, x1, y1 = (float(v) for v in bbox)
                    except Exception:
                        continue
                    if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                        continue
                    if x1 <= x0 or y1 <= y0:
                        continue
                    chars.append((c, x0, y0, x1, y1))
            if chars:
                chars.sort(key=lambda item: item[1])
                lines.append(chars)
    return lines


def _match_brackets(chars: list[tuple[str, float, float, float, float]]) -> list[tuple[int, int]]:
    pairs: list[tuple[int, int]] = []
    stack: list[tuple[int, str]] = []
    for idx, (c, _x0, _y0, _x1, _y1) in enumerate(chars):
        if c in "([":
            stack.append((idx, c))
        elif c in ")]":
            expected = "(" if c == ")" else "["
            for s_idx in range(len(stack) - 1, -1, -1):
                if stack[s_idx][1] == expected:
                    open_idx = stack[s_idx][0]
                    del stack[s_idx:]
                    pairs.append((open_idx, idx))
                    break
    return pairs


class BracketBlankDetector:
    """Detects empty paired bracket blanks in canonical PDF coordinates."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    def detect(self, pdf_bytes: bytes, text_layer: Any | None = None) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        if not cfg.bracket_blank_detection_enabled:
            return []
        candidates: list[PdfFieldCandidate] = []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return candidates
        try:
            for page_idx in range(len(doc)):
                try:
                    page = doc[page_idx]
                    page_h = float(page.rect.height)
                    rawdict = page.get_text("rawdict")
                except Exception:
                    continue
                if not isinstance(rawdict, dict):
                    continue
                for chars in _parse_chars(rawdict):
                    candidates.extend(
                        self._line_candidates(chars, page_idx, page_h)
                    )
        finally:
            try:
                doc.close()
            except Exception:
                pass
        return candidates

    def _line_candidates(
        self,
        chars: list[tuple[str, float, float, float, float]],
        page_idx: int,
        page_h: float,
    ) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        out: list[PdfFieldCandidate] = []
        for open_idx, close_idx in _match_brackets(chars):
            if close_idx <= open_idx + 1:
                continue
            open_ch = chars[open_idx]
            close_ch = chars[close_idx]
            interior = chars[open_idx + 1 : close_idx]
            interior_text = "".join(ch[0] for ch in interior)
            if not interior_text:
                continue
            if any(ch not in _ALLOWED_INTERIOR for ch in interior_text):
                continue
            if not any(ch in _REQUIRED_BLANK_CHAR for ch in interior_text):
                continue
            # Interior width between the inner edges of the bracket glyphs.
            gap_x0 = open_ch[3]
            gap_x1 = close_ch[1]
            if gap_x1 - gap_x0 < cfg.bracket_blank_min_width_pt:
                continue

            x0 = gap_x0 + 0.5
            x1 = gap_x1 - 0.5
            if x1 <= x0:
                continue
            y_top = min(open_ch[2], close_ch[2])
            y_bottom = max(open_ch[4], close_ch[4])
            height = y_bottom - y_top
            if height <= 0:
                continue
            canonical_y = page_h - y_bottom
            if not all(math.isfinite(v) for v in (x0, canonical_y, x1 - x0, height)):
                continue
            rx = round(x0, 2)
            ry = round(canonical_y, 2)
            rw = round(x1 - x0, 2)
            rh = round(height, 2)
            try:
                rect = PdfRect(x=rx, y=ry, width=rw, height=rh)
            except Exception:
                continue
            baseline = {
                "x0": rx,
                "x1": round(rx + rw, 2),
                "y": ry,
            }
            kind = "parentheses" if open_ch[0] == "(" else "square_brackets"
            out.append(
                PdfFieldCandidate(
                    pageIndex=page_idx,
                    rect=rect,
                    candidateType="BRACKET_BLANK",
                    sources=["BRACKET_BLANK"],
                    confidence=float(cfg.bracket_blank_min_confidence),
                    baseline=baseline,
                    metadata={
                        "bracket_kind": kind,
                        "interior": interior_text[:40],
                        "baseline": baseline,
                    },
                )
            )
        return out
