"""Precision filter for decorative LONG_LINE false positives.

Two generalized rules (no fixture-specific coordinates/text):
1. Wide decorative separator: a line spanning a large fraction of the page is
   rejected only when it is NOT part of a worksheet series of similar-width
   lines and has no normal-size prompt text above/left.  Real worksheet answer
   lines frequently span 80-90% of the page width and come in a vertical series.
2. Heading underline: line sits immediately below a visibly larger heading
   (font size above the page's median text size).

Only graphic line-like fields (OPENCV/VECTOR/LINEBLANK HORIZONTAL_LINE /
VECTOR_LINE / LONG_LINE) are considered; explicit text/underline/checkbox
fields are never touched.
"""
from __future__ import annotations

import math
from typing import Any

import fitz

from app.detector.config import DetectorConfig

_LINE_SOURCES = frozenset({"OPENCV", "VECTOR", "LINEBLANK"})
_LINE_TYPES = frozenset({"HORIZONTAL_LINE", "VECTOR_LINE", "LONG_LINE"})

# Worksheet series: neighbouring wide answer lines with comparable width.
_SERIES_MIN_WIDTH_RATIO = 0.85
_SERIES_MIN_VERT_GAP_PT = 8.0
_SERIES_MAX_VERT_GAP_PT = 160.0
_SERIES_MIN_X_OVERLAP = 0.60
# Prompt left of the line on the same visual row.
_PROMPT_LEFT_MAX_GAP_PT = 24.0
_PROMPT_LEFT_BAND_ABOVE_PT = 15.0
_PROMPT_LEFT_BAND_BELOW_PT = 3.0


def _page_text_lines(page: fitz.Page) -> list[dict[str, Any]]:
    """Text lines with top-left bbox and max font size on the line."""
    lines: list[dict[str, Any]] = []
    try:
        rawdict = page.get_text("rawdict")
    except Exception:
        return lines
    for block in (rawdict or {}).get("blocks", []) or []:
        if not isinstance(block, dict) or block.get("type") != 0:
            continue
        for line in block.get("lines", []) or []:
            bbox = line.get("bbox")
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
            max_size = 0.0
            char_count = 0
            text_parts: list[str] = []
            sizes: list[tuple[float, int]] = []
            for span in line.get("spans", []) or []:
                if not isinstance(span, dict):
                    continue
                try:
                    size = float(span.get("size", 0.0) or 0.0)
                except Exception:
                    size = 0.0
                chars = span.get("chars", []) or []
                span_chars = 0
                for ch in chars:
                    c = ch.get("c", "") if isinstance(ch, dict) else ""
                    if isinstance(c, str):
                        text_parts.append(c)
                        span_chars += 1
                if span_chars <= 0 and isinstance(span.get("text"), str):
                    span_chars = len(span["text"])
                    text_parts.append(span["text"])
                if span_chars > 0 and size > 0:
                    sizes.append((size, span_chars))
                    char_count += span_chars
                    max_size = max(max_size, size)
            if max_size <= 0:
                continue
            lines.append(
                {
                    "x0": x0,
                    "y0": y0,
                    "x1": x1,
                    "y1": y1,
                    "font_size": max_size,
                    "char_count": char_count,
                    "text": "".join(text_parts).strip(),
                    "sizes": sizes,
                }
            )
    return lines


def _weighted_median_size(lines: list[dict[str, Any]]) -> float:
    pairs: list[tuple[float, int]] = []
    for line in lines:
        for size, count in line.get("sizes", []) or []:
            if size > 0 and count > 0:
                pairs.append((size, count))
    if not pairs:
        return 0.0
    pairs.sort(key=lambda p: p[0])
    total = sum(c for _s, c in pairs)
    acc = 0
    for size, count in pairs:
        acc += count
        if acc >= total / 2.0:
            return size
    return pairs[-1][0]


def _is_line_field(field: dict[str, Any]) -> bool:
    source = str(field.get("source") or "").upper()
    ctype = str(field.get("candidateType") or field.get("type") or "").upper()
    return source in _LINE_SOURCES and ctype in _LINE_TYPES


def _line_under_heading(
    x: float,
    width: float,
    y: float,
    info: dict[str, Any],
    cfg: DetectorConfig,
) -> bool:
    """True when the line sits immediately below a visibly larger heading."""
    page_h = info["height"]
    line_y_top = page_h - y
    median_font = info["median_font"]
    if median_font <= 0:
        return False
    for text_line in info["lines"]:
        if text_line["font_size"] < median_font * cfg.long_line_heading_size_ratio:
            continue
        gap = line_y_top - text_line["y1"]
        if gap < -2.0 or gap > cfg.long_line_heading_gap_pt:
            continue
        hx0, hx1 = text_line["x0"], text_line["x1"]
        overlap = max(0.0, min(x + width, hx1) - max(x, hx0))
        if overlap >= 0.5 * max(1.0, hx1 - hx0) or (
            abs(x - hx0) <= 10.0 and x + width >= hx1
        ):
            return True
    return False


def _has_prompt_above(
    x: float,
    width: float,
    y: float,
    info: dict[str, Any],
    cfg: DetectorConfig,
) -> bool:
    """True when normal-size prompt text sits immediately above the line."""
    page_h = info["height"]
    line_y_top = page_h - y
    median_font = info["median_font"]
    heading_floor = (
        median_font * cfg.long_line_heading_size_ratio if median_font > 0 else 0.0
    )
    for text_line in info["lines"]:
        # A large heading is not a prompt (handled by the heading rule).
        if heading_floor > 0 and text_line["font_size"] >= heading_floor:
            continue
        gap = line_y_top - text_line["y1"]
        if gap < -2.0 or gap > cfg.long_line_heading_gap_pt:
            continue
        hx0, hx1 = text_line["x0"], text_line["x1"]
        overlap = max(0.0, min(x + width, hx1) - max(x, hx0))
        if overlap >= 0.5 * max(1.0, hx1 - hx0) or (
            abs(x - hx0) <= 10.0 and x + width >= hx1
        ):
            return True
    return False


def _has_prompt_left(
    x: float,
    width: float,
    y: float,
    info: dict[str, Any],
    cfg: DetectorConfig,
) -> bool:
    """True when normal-size prompt text sits immediately left of the line."""
    page_h = info["height"]
    median_font = info["median_font"]
    heading_floor = (
        median_font * cfg.long_line_heading_size_ratio if median_font > 0 else 0.0
    )
    line_y0 = y - _PROMPT_LEFT_BAND_BELOW_PT
    line_y1 = y + _PROMPT_LEFT_BAND_ABOVE_PT
    for text_line in info["lines"]:
        if heading_floor > 0 and text_line["font_size"] >= heading_floor:
            continue
        tx0, ty0_top, tx1, ty1_top = (
            text_line["x0"],
            text_line["y0"],
            text_line["x1"],
            text_line["y1"],
        )
        # top-origin -> canonical bottom-left
        ty0 = page_h - ty1_top
        ty1 = page_h - ty0_top
        if tx1 > x + 2.0 or tx1 < x - _PROMPT_LEFT_MAX_GAP_PT:
            continue
        vertical_overlap = max(0.0, min(line_y1, ty1) - max(line_y0, ty0))
        if vertical_overlap >= 0.5 * max(1.0, ty1 - ty0):
            return True
    return False


def _is_in_similar_width_series(
    field: dict[str, Any],
    x: float,
    width: float,
    y: float,
    page_fields: list[dict[str, Any]],
    info: dict[str, Any],
) -> bool:
    """True when another line on the page has similar width nearby vertically."""
    page_w = info["width"]
    if page_w <= 0 or width <= 0:
        return False
    for other in page_fields:
        if other is field or not isinstance(other, dict) or not _is_line_field(other):
            continue
        rect = other.get("rect")
        if not isinstance(rect, dict):
            continue
        try:
            ox = float(rect.get("x", 0.0))
            ow = float(rect.get("width", 0.0))
            oy = float(rect.get("y", 0.0))
        except Exception:
            continue
        if ow <= 0:
            continue
        width_ratio = min(width, ow) / max(width, ow)
        if width_ratio < _SERIES_MIN_WIDTH_RATIO:
            continue
        vert_gap = abs(oy - y)
        if vert_gap < _SERIES_MIN_VERT_GAP_PT or vert_gap > _SERIES_MAX_VERT_GAP_PT:
            continue
        overlap = max(0.0, min(x + width, ox + ow) - max(x, ox))
        if overlap / max(1.0, min(width, ow)) >= _SERIES_MIN_X_OVERLAP:
            return True
    return False


def filter_decorative_long_lines(
    fields: list[dict[str, Any]],
    pdf_bytes: bytes,
    cfg: DetectorConfig | None = None,
) -> list[dict[str, Any]]:
    """Return fields with decorative full-width/heading-underlines removed."""
    cfg = cfg or DetectorConfig()
    if not cfg.long_line_decorative_filter_enabled:
        return fields
    if not fields:
        return fields

    pages_info: dict[int, dict[str, Any]] = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception:
        return fields
    try:
        for page_idx in range(len(doc)):
            page = doc[page_idx]
            lines = _page_text_lines(page)
            pages_info[page_idx] = {
                "width": float(page.rect.width),
                "height": float(page.rect.height),
                "lines": lines,
                "median_font": _weighted_median_size(lines),
            }
    finally:
        try:
            doc.close()
        except Exception:
            pass

    fields_by_page: dict[int, list[dict[str, Any]]] = {}
    for field in fields:
        if isinstance(field, dict) and isinstance(field.get("page"), int):
            fields_by_page.setdefault(field["page"], []).append(field)

    kept: list[dict[str, Any]] = []
    for field in fields:
        if not isinstance(field, dict) or not _is_line_field(field):
            kept.append(field)
            continue
        rect = field.get("rect")
        page_idx = field.get("page")
        if not isinstance(rect, dict) or not isinstance(page_idx, int):
            kept.append(field)
            continue
        info = pages_info.get(page_idx)
        if not info:
            kept.append(field)
            continue
        try:
            x = float(rect.get("x", 0.0))
            width = float(rect.get("width", 0.0))
            y = float(rect.get("y", 0.0))
        except Exception:
            kept.append(field)
            continue
        if width <= 0 or info["width"] <= 0:
            kept.append(field)
            continue

        # Rule 1: large heading underline (decorative section/chapter rule).
        if _line_under_heading(x, width, y, info, cfg):
            continue

        # Rule 2: very wide line.  Keep it when it belongs to a worksheet
        # series of similar-width lines or has a normal prompt above/left;
        # reject an isolated bare separator.
        if width >= info["width"] * cfg.long_line_decorative_max_width_ratio:
            in_series = _is_in_similar_width_series(
                field, x, width, y, fields_by_page.get(page_idx, []), info
            )
            has_prompt = _has_prompt_above(x, width, y, info, cfg) or _has_prompt_left(
                x, width, y, info, cfg
            )
            if not in_series and not has_prompt:
                continue

        kept.append(field)
    return kept
