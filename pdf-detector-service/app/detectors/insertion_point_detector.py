"""E4.4 — Insertion-point / text-gap detector (conservative).

Finds explicit text gaps between consecutive words on the same visual row
that are anomalously wide relative to the page's ordinary inter-word spacing.
Rejects justified rows (multiple wide gaps), column gutters (gaps crossing the
page center / spanning full two-column width) and lines already containing
explicit blank markers handled by existing detectors.
"""
from __future__ import annotations

import math
import statistics
from typing import Any

import fitz

from app.detector.config import DetectorConfig
from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect


class InsertionPointDetector:
    """Detects conservative insertion-point gaps in canonical PDF points."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    def detect(self, pdf_bytes: bytes, text_layer: Any | None = None) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        if not cfg.insertion_point_detection_enabled:
            return []
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            return []
        out: list[PdfFieldCandidate] = []
        try:
            for page_idx in range(len(doc)):
                try:
                    page = doc[page_idx]
                    page_w = float(page.rect.width)
                    page_h = float(page.rect.height)
                    raw_words = page.get_text("words")
                except Exception:
                    continue
                words = self._normalize_words(raw_words, page_w, page_h)
                if not words:
                    continue
                rows = self._group_rows(words)
                out.extend(self._detect_page(rows, page_idx, page_w, page_h))
        finally:
            try:
                doc.close()
            except Exception:
                pass
        return out

    @staticmethod
    def _normalize_words(raw_words: Any, page_w: float, page_h: float) -> list[dict[str, Any]]:
        words: list[dict[str, Any]] = []
        for item in raw_words or []:
            try:
                x0, y0, x1, y1, text = (
                    float(item[0]),
                    float(item[1]),
                    float(item[2]),
                    float(item[3]),
                    str(item[4]),
                )
            except Exception:
                continue
            if not text.strip():
                continue
            if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
                continue
            if x1 <= x0 or y1 <= y0:
                continue
            # Top-left fitz points -> canonical bottom-left points.
            cy0 = page_h - y1
            words.append(
                {
                    "x0": x0,
                    "x1": x1,
                    "y0": cy0,
                    "y1": cy0 + (y1 - y0),
                    "text": text,
                }
            )
        return words

    @staticmethod
    def _group_rows(words: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
        rows: list[list[dict[str, Any]]] = []
        for word in sorted(words, key=lambda w: (w["y0"], w["x0"])):
            placed = False
            for row in rows:
                ref = row[0]
                ref_c = (ref["y0"] + ref["y1"]) / 2.0
                w_c = (word["y0"] + word["y1"]) / 2.0
                ref_h = ref["y1"] - ref["y0"]
                w_h = word["y1"] - word["y0"]
                tol = max(2.5, 0.4 * max(ref_h, w_h))
                if abs(w_c - ref_c) <= tol:
                    row.append(word)
                    placed = True
                    break
            if not placed:
                rows.append([word])
        for row in rows:
            row.sort(key=lambda w: w["x0"])
        return rows

    def _detect_page(
        self,
        rows: list[list[dict[str, Any]]],
        page_idx: int,
        page_w: float,
        page_h: float,
    ) -> list[PdfFieldCandidate]:
        cfg = self._cfg
        all_gaps: list[tuple[float, float]] = []  # (gap_width, row_height)
        for row in rows:
            if len(row) < 2:
                continue
            heights = [w["y1"] - w["y0"] for w in row]
            row_h = statistics.median(heights) if heights else 0.0
            for prev, nxt in zip(row, row[1:]):
                gap = nxt["x0"] - prev["x1"]
                if gap > 0:
                    all_gaps.append((gap, row_h))

        if not all_gaps:
            return []
        median_h = statistics.median([h for _g, h in all_gaps if h > 0] or [12.0])
        normal_limit = max(12.0, 0.8 * median_h)
        normal_gaps = [g for g, h in all_gaps if 0.0 < g <= normal_limit and g < 0.05 * page_w]
        if normal_gaps:
            normal_median = statistics.median(normal_gaps)
        else:
            normal_median = max(1.0, 0.25 * median_h)
        base_threshold = max(
            cfg.insertion_point_min_gap_pt,
            normal_median * cfg.insertion_point_median_gap_multiplier,
        )

        out: list[PdfFieldCandidate] = []
        for row in rows:
            if len(row) < 2:
                continue
            row_text = " ".join(w["text"] for w in row)
            if "_" in row_text or "..." in row_text or "…" in row_text:
                continue
            if any(ch in row_text for ch in "()[]"):
                continue
            heights = [w["y1"] - w["y0"] for w in row]
            row_h = statistics.median(heights) if heights else 0.0
            threshold = max(
                base_threshold,
                row_h * cfg.insertion_point_min_gap_height_ratio,
            )
            wide_gaps: list[tuple[dict[str, Any], dict[str, Any], float]] = []
            for prev, nxt in zip(row, row[1:]):
                gap = nxt["x0"] - prev["x1"]
                if gap < threshold:
                    continue
                if gap > page_w * 0.45:
                    continue
                wide_gaps.append((prev, nxt, gap))
            # Multiple wide gaps on one row = justified alignment / table row /
            # multi-column layout, never an insertion point. Count BEFORE
            # center/gutter guards so a table row whose one gap crosses the
            # page midpoint still fails the multi-gap rule.
            if len(wide_gaps) != 1:
                continue
            prev, nxt, gap = wide_gaps[0]
            # Inline insertion points live between spans of the same text
            # row/metrics.  A large size jump (e.g. a "Practice:" label next
            # to a smaller paragraph column) is a layout gap, not an inline
            # insertion point.
            prev_h = max(0.0, prev["y1"] - prev["y0"])
            next_h = max(0.0, nxt["y1"] - nxt["y0"])
            if prev_h > 0 and next_h > 0:
                if min(prev_h, next_h) / max(prev_h, next_h) < 0.65:
                    continue
            # Column gutter / two-column boundary guard.
            if prev["x1"] < page_w / 2.0 < nxt["x0"]:
                continue
            if (
                row[0]["x0"] <= page_w * 0.20
                and row[-1]["x1"] >= page_w * 0.78
                and gap >= page_w * 0.06
            ):
                continue
            pad = cfg.insertion_point_padding_pt
            x0 = prev["x1"] + pad
            x1 = nxt["x0"] - pad
            width = x1 - x0
            if width <= 1.0:
                continue
            row_y_top = max(w["y1"] for w in row)
            row_y_bottom = min(w["y0"] for w in row)
            height = row_y_top - row_y_bottom
            if height <= 0:
                continue
            canonical_y = row_y_bottom
            if not all(math.isfinite(v) for v in (x0, x1, canonical_y, height)):
                continue
            if not (0 <= canonical_y <= page_h and 0 <= x0 < x1 <= page_w):
                continue
            rx = round(x0, 2)
            ry = round(canonical_y, 2)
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
                    candidateType="INSERTION_POINT",
                    sources=["INSERTION_POINT"],
                    confidence=float(cfg.insertion_point_min_confidence),
                    baseline=baseline,
                    metadata={
                        "gap_width": round(gap, 2),
                        "threshold_pt": round(threshold, 2),
                        "normal_median_gap_pt": round(normal_median, 2),
                        "prev_word": prev["text"][:30],
                        "next_word": nxt["text"][:30],
                        "baseline": baseline,
                    },
                )
            )
        return out
