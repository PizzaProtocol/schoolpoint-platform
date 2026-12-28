"""E4.2 — Empty table cell / row detector (`TABLE_CELL`).

Runs independently of the existing blank_detector table-grid suppression.
Extracts closed 4-sided rectangular cells from vector line drawings (with an
optional raster line fallback), checks that the cell interior is empty, and
requires a form/fill signal: an adjacent filled cell directly above or to the
left inside the same table grid. Decorative grids and fully filled tables are
rejected; a partially filled table yields only its empty answer cells.
"""
from __future__ import annotations

import math
from typing import Any

import fitz

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect

_ALLOWED_EMPTY_CHARS = frozenset("_.·…")


class TableCellDetector:
    """Detects empty table cells with local fill/header evidence."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    def detect(self, pdf_bytes: bytes, text_layer: Any | None = None) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        if not cfg.table_cell_detection_enabled:
            return []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return []
        out: list[PdfFieldCandidate] = []
        raster_cache: list[Any] | None = None
        try:
            for page_idx in range(len(doc)):
                try:
                    page = doc[page_idx]
                    page_w = float(page.rect.width)
                    page_h = float(page.rect.height)
                except Exception:
                    continue
                hsegs, vsegs = self._vector_segments(page)
                cells = self._build_cells(hsegs, vsegs, page_w, page_h)
                if not cells and cfg.table_cell_enable_raster_fallback:
                    if raster_cache is None:
                        raster_cache = self._render_pages(pdf_bytes)
                    if page_idx < len(raster_cache):
                        gray, _pw, ph = raster_cache[page_idx]
                        rh, rv = self._raster_segments(gray, page_w, page_h)
                        cells = self._build_cells(rh, rv, page_w, page_h)
                if not cells:
                    continue
                chars = self._page_text_tokens(page, text_layer, page_idx, page_h)
                out.extend(self._cells_to_candidates(cells, chars, page_idx, page_w, page_h))
        finally:
            try:
                doc.close()
            except Exception:
                pass
        return out

    # ------------------------------------------------------------------
    # Line geometry extraction
    # ------------------------------------------------------------------
    @staticmethod
    def _vector_segments(page: fitz.Page) -> tuple[list[tuple[float, float, float]], list[tuple[float, float, float]]]:
        hsegs: list[tuple[float, float, float]] = []
        vsegs: list[tuple[float, float, float]] = []
        tol = 1.5
        min_len = 3.0

        def add_h(y: float, x0: float, x1: float) -> None:
            if x1 < x0:
                x0, x1 = x1, x0
            if x1 - x0 >= min_len:
                hsegs.append(((y), x0, x1))

        def add_v(x: float, y0: float, y1: float) -> None:
            if y1 < y0:
                y0, y1 = y1, y0
            if y1 - y0 >= min_len:
                vsegs.append(((x), y0, y1))

        try:
            drawings = page.get_drawings()
        except Exception:
            drawings = []
        for drawing in drawings or []:
            for item in drawing.get("items", []) or []:
                try:
                    kind = item[0]
                    if kind == "l":
                        p0, p1 = item[1], item[2]
                        x0, y0, x1, y1 = float(p0.x), float(p0.y), float(p1.x), float(p1.y)
                        if abs(y1 - y0) <= tol:
                            add_h((y0 + y1) / 2.0, x0, x1)
                        elif abs(x1 - x0) <= tol:
                            add_v((x0 + x1) / 2.0, y0, y1)
                    elif kind == "re":
                        r = item[1]
                        x0, y0, x1, y1 = float(r.x0), float(r.y0), float(r.x1), float(r.y1)
                        add_h(y0, x0, x1)
                        add_h(y1, x0, x1)
                        add_v(x0, y0, y1)
                        add_v(x1, y0, y1)
                except Exception:
                    continue
        return hsegs, vsegs

    @staticmethod
    def _render_pages(pdf_bytes: bytes) -> list[Any]:
        try:
            from app.services.pdf_renderer import render_pdf_pages_to_grayscale

            return list(render_pdf_pages_to_grayscale(pdf_bytes, DetectorConfig().dpi))
        except Exception:
            return []

    @staticmethod
    def _raster_segments(
        gray: Any,
        page_w: float,
        page_h: float,
    ) -> tuple[list[tuple[float, float, float]], list[tuple[float, float, float]]]:
        try:
            import cv2
            import numpy as np
        except Exception:
            return [], []
        try:
            h, w = gray.shape[:2]
            if h <= 0 or w <= 0:
                return [], []
            scale_x = w / page_w if page_w > 0 else 1.0
            scale_y = h / page_h if page_h > 0 else 1.0
            binary = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY_INV, 15, 8,
            )
            h_k = cv2.getStructuringElement(cv2.MORPH_RECT, (max(12, int(w * 0.04)), 1))
            v_k = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(12, int(h * 0.04))))
            hmask = cv2.morphologyEx(binary, cv2.MORPH_OPEN, h_k)
            vmask = cv2.morphologyEx(binary, cv2.MORPH_OPEN, v_k)
            h_contours, _ = cv2.findContours(hmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            v_contours, _ = cv2.findContours(vmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            hsegs: list[tuple[float, float, float]] = []
            vsegs: list[tuple[float, float, float]] = []
            for cnt in h_contours or []:
                x, y, cw, ch = cv2.boundingRect(cnt)
                if cw <= 0 or ch <= 0:
                    continue
                hsegs.append((
                    (y + ch / 2.0) / scale_y,
                    x / scale_x,
                    (x + cw) / scale_x,
                ))
            for cnt in v_contours or []:
                x, y, cw, ch = cv2.boundingRect(cnt)
                if cw <= 0 or ch <= 0:
                    continue
                vsegs.append((
                    (x + cw / 2.0) / scale_x,
                    y / scale_y,
                    (y + ch) / scale_y,
                ))
            return hsegs, vsegs
        except Exception:
            return [], []

    def _build_cells(
        self,
        hsegs: list[tuple[float, float, float]],
        vsegs: list[tuple[float, float, float]],
        page_w: float,
        page_h: float,
    ) -> list[tuple[float, float, float, float]]:
        cfg = self._cfg
        if len(hsegs) < 2 or len(vsegs) < 2:
            return []
        tol = cfg.table_cell_line_tolerance_pt
        xs = self._cluster_coords([s[0] for s in vsegs], tol)
        ys = self._cluster_coords([s[0] for s in hsegs], tol)
        if len(xs) < 2 or len(ys) < 2:
            return []

        def covered_h(y: float, x0: float, x1: float) -> bool:
            intervals = sorted(
                (max(s1, x0), min(s2, x1))
                for sy, s1, s2 in hsegs
                if abs(sy - y) <= tol and min(s2, x1) > max(s1, x0)
            )
            return self._covers_interval(intervals, x0, x1, tol)

        def covered_v(x: float, y0: float, y1: float) -> bool:
            intervals = sorted(
                (max(s1, y0), min(s2, y1))
                for sx, s1, s2 in vsegs
                if abs(sx - x) <= tol and min(s2, y1) > max(s1, y0)
            )
            return self._covers_interval(intervals, y0, y1, tol)

        cells: list[tuple[float, float, float, float]] = []
        seen: set[tuple[int, int, int, int]] = set()
        for xi in range(len(xs) - 1):
            x0, x1 = xs[xi], xs[xi + 1]
            width = x1 - x0
            if width < cfg.table_cell_min_width_pt or width > page_w * cfg.table_cell_max_width_ratio:
                continue
            for yi in range(len(ys) - 1):
                y0, y1 = ys[yi], ys[yi + 1]
                height = y1 - y0
                if height < cfg.table_cell_min_height_pt or height > page_h * cfg.table_cell_max_height_ratio:
                    continue
                if not covered_h(y0, x0, x1):
                    continue
                if not covered_h(y1, x0, x1):
                    continue
                if not covered_v(x0, y0, y1):
                    continue
                if not covered_v(x1, y0, y1):
                    continue
                key = (round(x0), round(y0), round(x1), round(y1))
                if key in seen:
                    continue
                seen.add(key)
                cells.append((x0, y0, x1, y1))
        return cells

    @staticmethod
    def _cluster_coords(values: list[float], tol: float) -> list[float]:
        if not values:
            return []
        vals = sorted(values)
        clusters: list[list[float]] = [[vals[0]]]
        for v in vals[1:]:
            if abs(v - clusters[-1][-1]) <= tol:
                clusters[-1].append(v)
            else:
                clusters.append([v])
        return [sum(c) / len(c) for c in clusters]

    @staticmethod
    def _covers_interval(
        intervals: list[tuple[float, float]],
        start: float,
        end: float,
        tol: float,
    ) -> bool:
        cur = start
        for s0, s1 in intervals:
            if s0 > cur + tol:
                break
            if s1 > cur:
                cur = s1
            if cur >= end - tol:
                return True
        return cur >= end - tol

    # ------------------------------------------------------------------
    # Text occupancy
    # ------------------------------------------------------------------
    @staticmethod
    def _page_text_tokens(
        page: fitz.Page,
        text_layer: Any | None,
        page_idx: int,
        page_h: float,
    ) -> list[tuple[float, float, float, float, str]]:
        tokens: list[tuple[float, float, float, float, str]] = []
        try:
            rawdict = page.get_text("rawdict")
        except Exception:
            rawdict = {}
        for block in (rawdict or {}).get("blocks", []) or []:
            if not isinstance(block, dict) or block.get("type") != 0:
                continue
            for line in block.get("lines", []) or []:
                for span in line.get("spans", []) or []:
                    for ch in span.get("chars", []) or []:
                        c = ch.get("c")
                        bbox = ch.get("bbox")
                        if not isinstance(c, str) or not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                            continue
                        try:
                            x0, y0, x1, y1 = (float(v) for v in bbox)
                        except Exception:
                            continue
                        if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                            continue
                        if x1 <= x0 or y1 <= y0:
                            continue
                        tokens.append((x0, y0, x1, y1, c))
        if tokens:
            return tokens
        # Optional OCR fallback from shared TextLayer (canonical bottom-left).
        if text_layer is not None:
            for page in getattr(text_layer, "pages", []) or []:
                if int(getattr(page, "page_index", -1)) != int(page_idx):
                    continue
                for word in getattr(page, "words", []) or []:
                    try:
                        b = word.bbox
                        x0 = float(b.x)
                        x1 = x0 + float(b.width)
                        y1_top = page_h - float(b.y)
                        y0_top = y1_top - float(b.height)
                        tokens.append((x0, y0_top, x1, y1_top, str(word.text)))
                    except Exception:
                        continue
                break
        return tokens

    @staticmethod
    def _cell_content(
        cell: tuple[float, float, float, float],
        tokens: list[tuple[float, float, float, float, str]],
        inset: float = 1.0,
    ) -> str:
        cx0, cy0, cx1, cy1 = cell
        ix0, iy0, ix1, iy1 = cx0 + inset, cy0 + inset, cx1 - inset, cy1 - inset
        chars: list[str] = []
        for x0, y0, x1, y1, c in tokens:
            if not c or not c.strip():
                continue
            mx = (x0 + x1) / 2.0
            my = (y0 + y1) / 2.0
            if ix0 <= mx <= ix1 and iy0 <= my <= iy1:
                chars.append(c)
        return "".join(chars)

    # ------------------------------------------------------------------
    # Grid structure / fill evidence
    # ------------------------------------------------------------------
    def _cells_to_candidates(
        self,
        cells: list[tuple[float, float, float, float]],
        tokens: list[tuple[float, float, float, float, str]],
        page_idx: int,
        page_w: float,
        page_h: float,
    ) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        tol = max(2.0, cfg.table_cell_line_tolerance_pt)
        contents = [self._cell_content(cell, tokens) for cell in cells]
        filled = [
            bool(content) and any(ch not in _ALLOWED_EMPTY_CHARS for ch in content)
            for content in contents
        ]
        if not any(filled) or not any(not f for f in filled):
            return []

        n = len(cells)
        parent = list(range(n))

        def find(a: int) -> int:
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        def union(a: int, b: int) -> None:
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[rb] = ra

        def adjacent(i: int, j: int) -> bool:
            ax0, ay0, ax1, ay1 = cells[i]
            bx0, by0, bx1, by1 = cells[j]
            y_overlap = min(ay1, by1) - max(ay0, by0)
            x_overlap = min(ax1, bx1) - max(ax0, bx0)
            h_touch = abs(ax1 - bx0) <= tol or abs(bx1 - ax0) <= tol
            v_touch = abs(ay1 - by0) <= tol or abs(by1 - ay0) <= tol
            if h_touch and y_overlap >= 0.5 * min(ay1 - ay0, by1 - by0):
                return True
            if v_touch and x_overlap >= 0.5 * min(ax1 - ax0, bx1 - bx0):
                return True
            return False

        for i in range(n):
            for j in range(i + 1, n):
                if adjacent(i, j):
                    union(i, j)

        components: dict[int, list[int]] = {}
        for i in range(n):
            components.setdefault(find(i), []).append(i)

        out: list[PdfFieldCandidate] = []
        for indices in components.values():
            for i in indices:
                if filled[i]:
                    continue
                cx0, cy0, cx1, cy1 = cells[i]
                has_label = False
                for j in indices:
                    if not filled[j]:
                        continue
                    ox0, oy0, ox1, oy1 = cells[j]
                    # Filled label directly above this cell.
                    same_col = min(cx1, ox1) - max(cx0, ox0) >= 0.7 * (cx1 - cx0)
                    directly_above = abs(oy1 - cy0) <= tol
                    # Filled label directly to the left of this cell.
                    same_row = min(cy1, oy1) - max(cy0, oy0) >= 0.7 * (cy1 - cy0)
                    directly_left = abs(ox1 - cx0) <= tol
                    if (same_col and directly_above) or (same_row and directly_left):
                        has_label = True
                        break
                if not has_label:
                    continue
                pad = cfg.table_cell_padding_pt
                rx0, ry0, rx1, ry1 = cx0 + pad, cy0 + pad, cx1 - pad, cy1 - pad
                if rx1 - rx0 <= 1.0 or ry1 - ry0 <= 1.0:
                    continue
                # Top-left fitz points -> canonical bottom-left points.
                x = rx0
                y = page_h - ry1
                width = rx1 - rx0
                height = ry1 - ry0
                if not all(math.isfinite(v) for v in (x, y, width, height)):
                    continue
                if not (0 <= x and x + width <= page_w + 0.5 and 0 <= y and y + height <= page_h + 0.5):
                    continue
                rx = round(x, 2)
                ry = round(y, 2)
                rw = round(width, 2)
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
                out.append(
                    PdfFieldCandidate(
                        pageIndex=page_idx,
                        rect=rect,
                        candidateType="TABLE_CELL",
                        sources=["TABLE_CELL"],
                        confidence=float(cfg.table_cell_min_confidence),
                        baseline=baseline,
                        metadata={
                            "table_cell": True,
                            "filled_neighbor_evidence": True,
                            "baseline": baseline,
                        },
                    )
                )
        return out
