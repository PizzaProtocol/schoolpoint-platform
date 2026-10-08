"""Dotted blank detector: finds fill-in blanks in scanned/raster PDFs.

Supports two blank patterns:
  1. Dot sequences — horizontal rows of small printed dots.
  2. Thin solid lines — thin horizontal lines used as fill-in blanks.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

import cv2
import numpy as np

from app.detector.config import DetectorConfig
from app.detectors.models import BBox, DetectedBlank


@dataclass(frozen=True)
class _DotComponent:
    """Internal representation of a small connected component."""

    x: int
    y: int
    w: int
    h: int
    area: int
    cx: float
    cy: float


@dataclass(frozen=True)
class _DotSequence:
    """A validated horizontal sequence of dot components."""

    dots: list[_DotComponent]
    x0: int
    x1: int
    y_min: int
    y_max: int
    dot_count: int
    span_px: float
    mean_gap: float
    std_gap: float
    gap_cv: float


@dataclass(frozen=True)
class _ThinLine:
    """A detected thin horizontal line (potential blank)."""

    x: int
    y: int
    w: int
    h: int
    area: int


class DottedBlankDetector:
    """Detects blank fields in scanned/raster PDFs.

    Designed for fill-in blanks rendered as either:
      - Horizontal rows of printed dots (dot sequences).
      - Thin solid horizontal lines (thin lines).

    Algorithm:
        1. Adaptive binarization of the grayscale page image.
        2. Connected component analysis.
        3a. Dot-sequence path: filter small components, group by Y, validate gaps.
        3b. Thin-line path: filter by height/width, validate aspect ratio.
        4. Merge results from both paths.
        5. Clearance validation: sufficient clear space above the blank.
        6. BBox output in PyMuPDF rawdict coordinates (origin top-left, y down).
    """

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self._cfg = cfg or DetectorConfig()

    def detect(
        self,
        gray: np.ndarray,
        page_num: int,
        page_w_pt: float,
        page_h_pt: float,
    ) -> list[DetectedBlank]:
        """Detect blank fields on a single rendered page.

        Args:
            gray: Grayscale image of the page (uint8 numpy array).
            page_num: Zero-based page index.
            page_w_pt: Page width in PDF points.
            page_h_pt: Page height in PDF points.

        Returns:
            List of DetectedBlank with source="DOTTED", type="DOTTED_BLANK".
        """
        cfg = self._cfg
        scale = cfg.scale

        # 1. Binarize
        binary = cv2.adaptiveThreshold(
            gray,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY_INV,
            cfg.adaptive_block_size,
            cfg.adaptive_c,
        )

        # 2. Connected components
        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(
            binary, connectivity=8,
        )

        # 2b. Also run on morphologically closed binary (reconnect thin gaps)
        close_kernel = cv2.getStructuringElement(
            cv2.MORPH_RECT, (11, 1),
        )
        closed = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, close_kernel)
        num_labels_c, labels_c, stats_c, centroids_c = cv2.connectedComponentsWithStats(
            closed, connectivity=8,
        )

        # Dot candidates (shared by standalone + inline dot paths)
        y_groups: dict[int, list] = {}
        if cfg.dotted_enable_dot_sequences:
            dots = self._extract_dot_candidates(
                stats, centroids, num_labels, scale,
            )
            if dots:
                y_groups = self._group_by_y(dots, scale)

        # 3a. Dot-sequence detection
        dot_blanks: list[DetectedBlank] = []
        merged: list[_DotSequence] = []
        if cfg.dotted_enable_dot_sequences and y_groups:
            sequences = self._assemble_sequences(y_groups, scale)
            merged = self._merge_fragments(sequences, scale)
            for seq in merged:
                    # Post-merge consistency: reject if merged sequence
                    # contains mixed component sizes (text + dots merged)
                    all_heights = [d.h for d in seq.dots]
                    h_cv = float(np.std(all_heights) / np.mean(all_heights)) if all_heights else float("inf")
                    if h_cv > cfg.dotted_max_component_h_cv:
                        continue

                    # Dot sequences: reject if in top 10% of page
                    top_10_pct = int(0.10 * gray.shape[0])
                    if seq.y_min < top_10_pct:
                        continue

                    dot_blanks.append(
                        self._to_detected_blank(
                            seq, page_num, page_h_pt, scale,
                            profile="DOTTED_STANDALONE",
                        )
                    )

        # 3b. Thin-line detection (use morphologically closed binary)
        line_blanks: list[DetectedBlank] = []
        if cfg.dotted_enable_thin_lines:
            thin_lines = self._extract_thin_lines(stats_c, num_labels_c, scale)
            for tl in thin_lines:
                if self._validate_clearance(gray, tl.x, tl.x + tl.w,
                                            tl.y, tl.y + tl.h, scale):
                    line_blanks.append(
                        self._to_line_blank(tl, page_num, page_h_pt, scale)
                    )

        # 3c. Inline dotted detection (short blanks in text / table cells)
        max_dot_w_pt = page_w_pt * cfg.dotted_separator_max_width_ratio
        inline_blanks: list[DetectedBlank] = []
        if cfg.dotted_enable_dot_sequences:
            # Rows occupied by WIDE structural dotted rules (separators).
            # Any inline fragment on such a row is part of the rule, not a
            # blank.  (The standalone path already re-forms the full rule.)
            rule_tol = cfg.dotted_y_tolerance_pt * 2.0
            rule_rows: list[tuple[float, float]] = [
                (s.y_min / scale - rule_tol, s.y_max / scale + rule_tol)
                for s in merged
                if (s.x1 - s.x0) / scale > max_dot_w_pt
            ]

            inline_seqs = self._assemble_inline_sequences(
                y_groups, scale, page_w_pt,
            )
            # Merge same-row fragments (e.g. a dotted rule split by a wide
            # gap) so structural rules re-form into wide runs that are
            # excluded by the width-ratio filter below.
            inline_seqs = self._merge_fragments(inline_seqs, scale)
            for seq in inline_seqs:
                # Top-10% page guard (same as standalone path)
                top_10_pct = int(0.10 * gray.shape[0])
                if seq.y_min < top_10_pct:
                    continue
                # Not on a structural dotted-rule row
                y0_pt = seq.y_min / scale
                y1_pt = seq.y_max / scale
                if any(r0 <= y1_pt and r1 >= y0_pt for r0, r1 in rule_rows):
                    continue
                # Text-embedded fragment veto: dot-like runs surrounded by
                # dense ink are glyph fragments (i-dots, punctuation,
                # diacritics inside a text row), not fill-in blanks. True
                # inline blanks sit in sparse cells/slots. Fail-open on
                # degenerate geometry (missing context never rejects).
                if self._neighborhood_density(gray, seq, scale) > cfg.dotted_inline_max_neighborhood_density:
                    continue
                inline_blanks.append(
                    self._to_detected_blank(
                        seq, page_num, page_h_pt, scale,
                        profile="DOTTED_INLINE",
                    )
                )

        # 4a. Structural exclusion: page-wide dotted rules and solid rules
        # (separators, table lines) are NOT fill-in blanks.  Exclude by
        # width-ratio: a single continuous run wider than the threshold is
        # a structural element, not a blank.  (Row-density structural
        # detection is not used here: scattered short blanks on one text
        # line can sum to page-wide density and would be wrongly removed.)
        max_line_w_pt = page_w_pt * cfg.thin_line_structural_max_width_ratio
        dot_blanks = [
            db for db in dot_blanks
            if db.bbox.width <= max_dot_w_pt
        ]
        inline_blanks = [
            db for db in inline_blanks
            if db.bbox.width <= max_dot_w_pt
        ]
        line_blanks = [
            lb for lb in line_blanks
            if lb.bbox.width <= max_line_w_pt
        ]

        # 4b. Merge: line blanks first, then standalone dot blanks, then
        # inline blanks (dedup against already-accepted candidates)
        all_blanks = line_blanks  # thin lines are higher confidence
        for db in dot_blanks:
            if not any(self._overlaps(db, accept) for accept in all_blanks):
                all_blanks.append(db)
        for ib in inline_blanks:
            if not any(self._overlaps(ib, accept) for accept in all_blanks):
                all_blanks.append(ib)

        return all_blanks

    # ------------------------------------------------------------------
    # Dot-sequence path
    # ------------------------------------------------------------------

    def _extract_dot_candidates(
        self,
        stats: np.ndarray,
        centroids: np.ndarray,
        num_labels: int,
        scale: float,
    ) -> list[_DotComponent]:
        """Filter connected components to dot-like candidates."""
        cfg = self._cfg
        max_w_px = int(cfg.dotted_max_dot_width_pt * scale)
        max_h_px = int(cfg.dotted_max_dot_height_pt * scale)
        max_area = cfg.dotted_max_dot_area_px

        dots: list[_DotComponent] = []
        for i in range(1, num_labels):
            x, y, w, h, area = stats[i]
            if w <= max_w_px and h <= max_h_px and area <= max_area:
                dots.append(_DotComponent(
                    x=x, y=y, w=w, h=h, area=area,
                    cx=centroids[i][0], cy=centroids[i][1],
                ))
        return dots

    def _group_by_y(
        self, dots: list[_DotComponent], scale: float,
    ) -> dict[int, list[_DotComponent]]:
        """Group dot components by approximate Y position."""
        tol_px = max(1, int(round(self._cfg.dotted_y_tolerance_pt * scale)))
        groups: dict[int, list[_DotComponent]] = defaultdict(list)
        for d in dots:
            key = int(round(d.cy / tol_px) * tol_px)
            groups[key].append(d)
        return dict(groups)

    def _assemble_sequences(
        self,
        y_groups: dict[int, list[_DotComponent]],
        scale: float,
    ) -> list[_DotSequence]:
        """For each Y-group, sort by X, compute gaps, validate sequence."""
        cfg = self._cfg
        min_count = cfg.dotted_min_dot_count
        min_span_px = cfg.dotted_min_span_pt * scale
        min_gap_px = cfg.dotted_min_gap_pt * scale
        max_gap_px = cfg.dotted_max_gap_pt * scale
        max_cv = cfg.dotted_max_gap_cv

        max_vert_px = cfg.dotted_max_component_vert_span_pt * scale
        max_avg_h_px = cfg.dotted_max_component_avg_height_pt * scale

        sequences: list[_DotSequence] = []
        for _yg, group in y_groups.items():
            if len(group) < min_count:
                continue

            sorted_dots = sorted(group, key=lambda d: d.cx)

            # Outlier removal: when dots are mixed with text characters
            # in the same Y-group, text chars (h=16-17px) are taller than
            # dots (h=11-12px).  Remove components whose height exceeds
            # 1.2× the group minimum to prevent text from inflating
            # vert_span and avg_h, which would cause valid dot sequences
            # to be rejected.  Using min (not median) ensures the
            # threshold stays anchored to actual dot size even when text
            # characters outnumber dots.
            heights = [d.h for d in sorted_dots]
            min_h = float(min(heights))
            outlier_ceil = min_h * 1.2
            cleaned = [d for d in sorted_dots if d.h <= outlier_ceil]
            if len(cleaned) < min_count:
                continue
            sorted_dots = cleaned

            # Gap-based splitting: when text characters were interspersed
            # between dots, outlier removal leaves large gaps.  Split at
            # gaps > 2× the median gap so each sub-sequence represents
            # a continuous dot run.  This prevents wide false-positive
            # sequences that span the full page width.
            gaps_all = [sorted_dots[i].cx - sorted_dots[i-1].cx
                        for i in range(1, len(sorted_dots))]
            if gaps_all:
                median_gap = float(np.median(gaps_all))
                split_threshold = median_gap * 3.0
            else:
                split_threshold = float("inf")

            sub_groups: list[list] = []
            current_sub: list = [sorted_dots[0]]
            for i in range(1, len(sorted_dots)):
                gap = sorted_dots[i].cx - sorted_dots[i - 1].cx
                if gap > split_threshold:
                    sub_groups.append(current_sub)
                    current_sub = [sorted_dots[i]]
                else:
                    current_sub.append(sorted_dots[i])
            sub_groups.append(current_sub)

            for sub in sub_groups:
                if len(sub) < min_count:
                    continue

                x0 = sub[0].x
                x1 = sub[-1].x + sub[-1].w
                span_px = x1 - x0

                if span_px < min_span_px:
                    continue

                # Text rejection: reject sequences where components span too
                # much vertically or have large average height (text characters)
                y_min_comp = min(d.y for d in sub)
                y_max_comp = max(d.y + d.h for d in sub)
                vert_span = y_max_comp - y_min_comp
                avg_h = float(np.mean([d.h for d in sub]))
                if vert_span > max_vert_px or avg_h > max_avg_h_px:
                    continue

                # Component consistency: reject sequences where component
                # heights vary widely (text has varied character heights,
                # actual dots are uniform)
                h_values = [d.h for d in sub]
                h_std = float(np.std(h_values))
                h_mean = float(np.mean(h_values))
                h_cv = h_std / h_mean if h_mean > 0 else float("inf")
                if h_cv > cfg.dotted_max_component_h_cv:
                    continue

                sub_gaps = [sub[i].cx - sub[i - 1].cx
                            for i in range(1, len(sub))]

                if not sub_gaps:
                    continue

                mean_gap = float(np.mean(sub_gaps))
                std_gap = float(np.std(sub_gaps))
                gap_cv = std_gap / mean_gap if mean_gap > 0 else float("inf")

                if mean_gap < min_gap_px or mean_gap > max_gap_px:
                    continue
                if gap_cv > max_cv:
                    continue

                y_min = min(d.y for d in sub)
                y_max = max(d.y + d.h for d in sub)

                sequences.append(_DotSequence(
                    dots=sub,
                    x0=x0,
                    x1=x1,
                    y_min=y_min,
                    y_max=y_max,
                    dot_count=len(sub),
                    span_px=float(span_px),
                    mean_gap=mean_gap,
                    std_gap=std_gap,
                    gap_cv=gap_cv,
                ))

        return sequences

    def _merge_fragments(
        self, sequences: list[_DotSequence], scale: float,
    ) -> list[_DotSequence]:
        """Merge sequences that are on the same Y and close in X."""
        if not sequences:
            return []

        cfg = self._cfg
        merge_gap_px = cfg.dotted_merge_max_gap_pt * scale
        tol_px = max(1, int(round(cfg.dotted_y_tolerance_pt * scale * 2)))

        sorted_seqs = sorted(sequences, key=lambda s: (s.y_min, s.x0))
        merged: list[_DotSequence] = []
        current = sorted_seqs[0]

        for seq in sorted_seqs[1:]:
            y_close = abs(seq.y_min - current.y_min) <= tol_px
            x_gap = seq.x0 - current.x1
            x_close = 0 <= x_gap <= merge_gap_px

            if y_close and x_close:
                all_dots = sorted(
                    current.dots + seq.dots, key=lambda d: d.cx,
                )
                new_x0 = min(d.x for d in all_dots)
                new_x1 = max(d.x + d.w for d in all_dots)
                new_y_min = min(d.y for d in all_dots)
                new_y_max = max(d.y + d.h for d in all_dots)

                gaps = [
                    all_dots[i].cx - all_dots[i - 1].cx
                    for i in range(1, len(all_dots))
                ]
                mean_gap = float(np.mean(gaps)) if gaps else 0.0
                std_gap = float(np.std(gaps)) if gaps else 0.0
                gap_cv = std_gap / mean_gap if mean_gap > 0 else float("inf")

                current = _DotSequence(
                    dots=all_dots,
                    x0=new_x0,
                    x1=new_x1,
                    y_min=new_y_min,
                    y_max=new_y_max,
                    dot_count=len(all_dots),
                    span_px=float(new_x1 - new_x0),
                    mean_gap=mean_gap,
                    std_gap=std_gap,
                    gap_cv=gap_cv,
                )
            else:
                merged.append(current)
                current = seq

        merged.append(current)
        return merged

    # ------------------------------------------------------------------
    # Inline dotted path (short blanks in text / table cells)
    # ------------------------------------------------------------------

    def _assemble_inline_sequences(
        self,
        y_groups: dict[int, list[_DotComponent]],
        scale: float,
        page_w_pt: float,
    ) -> list[_DotSequence]:
        """Assemble short dotted sequences for DottedInline detection.

        Uses relaxed min_count and min_span but strict uniformity and
        structural exclusion checks.  Splits large Y-groups at big gaps
        so that short dotted runs are not obscured by adjacent text.
        """
        cfg = self._cfg
        min_count = cfg.dotted_inline_min_dot_count
        min_span_px = cfg.dotted_inline_min_span_pt * scale
        split_gap_px = cfg.dotted_inline_split_gap_pt * scale
        max_gap_px = cfg.dotted_inline_max_gap_pt * scale
        max_gap_cv = cfg.dotted_inline_max_gap_cv
        max_h_cv = cfg.dotted_inline_max_component_h_cv
        max_vert_px = cfg.dotted_inline_max_vert_span_pt * scale
        max_avg_h_px = cfg.dotted_inline_max_avg_height_pt * scale
        max_width_px = cfg.dotted_inline_max_width_ratio * page_w_pt * scale

        sequences: list[_DotSequence] = []
        for _yg, group in y_groups.items():
            if len(group) < min_count:
                continue

            sorted_dots = sorted(group, key=lambda d: d.cx)

            # Split into sub-sequences at gaps > split_gap_px (isolates
            # short dotted runs from adjacent text fragments)
            sub_seqs: list[list[_DotComponent]] = []
            current_sub: list[_DotComponent] = [sorted_dots[0]]
            for i in range(1, len(sorted_dots)):
                gap = sorted_dots[i].cx - sorted_dots[i - 1].cx
                if gap > split_gap_px:
                    sub_seqs.append(current_sub)
                    current_sub = [sorted_dots[i]]
                else:
                    current_sub.append(sorted_dots[i])
            sub_seqs.append(current_sub)

            for sub in sub_seqs:
                if len(sub) < min_count:
                    continue

                # Remove outlier components (text fragments) whose
                # height exceeds the dot-size ceiling.  Text chars are
                # taller; keeping them would spike avg_h and h_cv.
                cleaned = [d for d in sub if d.h <= max_avg_h_px]
                if len(cleaned) < min_count:
                    continue

                x0 = cleaned[0].x
                x1 = cleaned[-1].x + cleaned[-1].w
                span_px = x1 - x0

                if span_px < min_span_px:
                    continue

                # Full-width rejection (structural element)
                if span_px > max_width_px:
                    continue

                # Strict uniformity checks
                y_min_comp = min(d.y for d in cleaned)
                y_max_comp = max(d.y + d.h for d in cleaned)
                vert_span = y_max_comp - y_min_comp
                avg_h = float(np.mean([d.h for d in cleaned]))
                if vert_span > max_vert_px or avg_h > max_avg_h_px:
                    continue

                h_values = [d.h for d in cleaned]
                h_std = float(np.std(h_values))
                h_mean = float(np.mean(h_values))
                h_cv = h_std / h_mean if h_mean > 0 else float("inf")
                if h_cv > max_h_cv:
                    continue

                gaps = [cleaned[i].cx - cleaned[i - 1].cx for i in range(1, len(cleaned))]
                if not gaps:
                    continue
                mean_gap = float(np.mean(gaps))
                std_gap = float(np.std(gaps))
                gap_cv = std_gap / mean_gap if mean_gap > 0 else float("inf")

                if mean_gap > max_gap_px:
                    continue
                if gap_cv > max_gap_cv:
                    continue

                y_min = min(d.y for d in cleaned)
                y_max = max(d.y + d.h for d in cleaned)

                sequences.append(_DotSequence(
                    dots=cleaned,
                    x0=x0,
                    x1=x1,
                    y_min=y_min,
                    y_max=y_max,
                    dot_count=len(cleaned),
                    span_px=float(span_px),
                    mean_gap=mean_gap,
                    std_gap=std_gap,
                    gap_cv=gap_cv,
                ))

        return sequences

    def _neighborhood_density(
        self,
        gray: np.ndarray,
        seq: _DotSequence,
        scale: float,
    ) -> float:
        """Dark-pixel density of the ring surrounding a dot sequence.

        The ring is the seq bbox expanded by 8pt on every side, minus the
        bbox itself (the dots must not vote for their own neighborhood).
        Returns 0.0 on degenerate/empty geometry (fail-open: missing
        context never rejects a candidate).
        """
        try:
            cfg = self._cfg
            pad = max(1, int(round(8.0 * scale)))
            img_h, img_w = gray.shape[:2]
            ex0 = max(0, seq.x0 - pad)
            ey0 = max(0, seq.y_min - pad)
            ex1 = min(img_w, seq.x1 + pad)
            ey1 = min(img_h, seq.y_max + pad)
            if ex1 <= ex0 or ey1 <= ey0:
                return 0.0
            outer = gray[ey0:ey1, ex0:ex1]
            if outer.size == 0:
                return 0.0
            mask = np.ones_like(outer, dtype=bool)
            ix0 = max(0, seq.x0 - ex0)
            iy0 = max(0, seq.y_min - ey0)
            ix1 = min(outer.shape[1], seq.x1 - ex0)
            iy1 = min(outer.shape[0], seq.y_max - ey0)
            if ix1 > ix0 and iy1 > iy0:
                mask[iy0:iy1, ix0:ix1] = False
            ring = outer[mask]
            if ring.size == 0:
                return 0.0
            dark = np.sum(ring < cfg.clearance_dark_pixel_threshold)
            return float(dark) / float(ring.size)
        except Exception:
            return 0.0

    # ------------------------------------------------------------------
    # Thin-line path
    # ------------------------------------------------------------------

    def _extract_thin_lines(
        self,
        stats: np.ndarray,
        num_labels: int,
        scale: float,
    ) -> list[_ThinLine]:
        """Find thin horizontal lines that serve as fill-in blanks.

        Thin lines are components with:
          - Height within dotted_thin_line_min/max_h_pt range
          - Width >= dotted_thin_line_min_w_pt
          - Aspect ratio (w/h) >= dotted_thin_line_min_aspect
        """
        cfg = self._cfg
        min_h_px = max(1, int(round(cfg.dotted_thin_line_min_h_pt * scale)))
        max_h_px = max(min_h_px + 1, int(round(cfg.dotted_thin_line_max_h_pt * scale)))
        min_w_px = int(round(cfg.dotted_thin_line_min_w_pt * scale))
        min_aspect = cfg.dotted_thin_line_min_aspect

        lines: list[_ThinLine] = []
        for i in range(1, num_labels):
            x, y, w, h, area = stats[i]
            if h < min_h_px or h > max_h_px:
                continue
            if w < min_w_px:
                continue
            aspect = w / h if h > 0 else 0
            if aspect < min_aspect:
                continue
            lines.append(_ThinLine(x=x, y=y, w=w, h=h, area=area))

        return lines

    # ------------------------------------------------------------------
    # Clearance validation (shared)
    # ------------------------------------------------------------------

    def _validate_clearance(
        self,
        gray: np.ndarray,
        x0: int,
        x1: int,
        y_min: int,
        y_max: int,
        scale: float,
    ) -> bool:
        """Check that there is sufficient clear space above the blank.

        Scans upward from the top of the blank, looking for dark pixels
        that indicate text or other content. Returns True if clearance
        meets the minimum threshold.
        """
        cfg = self._cfg

        # Reject blanks too close to top of page (no room for text above)
        min_y_px = int(cfg.page_margin_ratio * gray.shape[0])
        if y_min < min_y_px:
            return False

        # Also reject if blank is in the top 10% of the page (likely header/footer)
        top_10_pct = int(0.10 * gray.shape[0])
        if y_min < top_10_pct:
            return False

        scan_px = int(cfg.max_clearance_scan_pt * scale)
        y_start = max(0, y_min - scan_px)
        x_start = max(0, x0)
        x_end = min(gray.shape[1], x1)

        if y_start >= y_min or x_end <= x_start:
            return False

        region = gray[y_start:y_min, x_start:x_end]
        if region.size == 0:
            return False

        # Reject if region is too dense (table lines, solid blocks)
        dark_total = np.sum(region < cfg.clearance_dark_pixel_threshold)
        density = dark_total / region.size
        if density > cfg.max_clearance_dark_pixel_density:
            return False

        # Require minimum text density above the blank (not just noise)
        if density < cfg.dotted_min_text_density_above:
            return False

        # Find the lowest dark row (closest to the blank)
        for row_idx in range(region.shape[0] - 1, -1, -1):
            row = region[row_idx]
            dark_px = np.sum(row < cfg.clearance_dark_pixel_threshold)
            row_density = dark_px / len(row) if len(row) > 0 else 0
            if row_density > cfg.clearance_row_density_threshold:
                clearance_px = y_min - (y_start + row_idx)
                clearance_pt = clearance_px / scale
                return clearance_pt >= cfg.dotted_min_clearance_pt

        # No dark pixels found above — blank has no text above it, reject
        return False

    # ------------------------------------------------------------------
    # BBox construction
    # ------------------------------------------------------------------

    def _to_detected_blank(
        self,
        seq: _DotSequence,
        page_num: int,
        page_h_pt: float,
        scale: float,
        profile: str | None = None,
    ) -> DetectedBlank:
        """Convert a validated dot sequence to a DetectedBlank."""
        x_pt = seq.x0 / scale
        y_pt = seq.y_min / scale
        w_pt = seq.span_px / scale
        h_pt = (seq.y_max - seq.y_min) / scale

        return DetectedBlank(
            page=page_num,
            type="DOTTED_BLANK",
            source="DOTTED",
            bbox=BBox(x=round(x_pt, 2), y=round(y_pt, 2),
                      width=round(w_pt, 2), height=round(h_pt, 2)),
            text=None,
            length=seq.dot_count,
            profile=profile,
        )

    def _to_line_blank(
        self,
        tl: _ThinLine,
        page_num: int,
        page_h_pt: float,
        scale: float,
    ) -> DetectedBlank:
        """Convert a validated thin line to a DetectedBlank."""
        x_pt = tl.x / scale
        y_pt = tl.y / scale
        w_pt = tl.w / scale
        h_pt = tl.h / scale

        return DetectedBlank(
            page=page_num,
            type="DOTTED_BLANK",
            source="DOTTED",
            bbox=BBox(x=round(x_pt, 2), y=round(y_pt, 2),
                      width=round(w_pt, 2), height=round(h_pt, 2)),
            text=None,
            length=None,
        )

    def _overlaps(self, a: DetectedBlank, b: DetectedBlank) -> bool:
        """Check if two DetectedBlank bboxes overlap significantly."""
        ax0, ay0 = a.bbox.x, a.bbox.y
        ax1, ay1 = ax0 + a.bbox.width, ay0 + a.bbox.height
        bx0, by0 = b.bbox.x, b.bbox.y
        bx1, by1 = bx0 + b.bbox.width, by0 + b.bbox.height

        ix0 = max(ax0, bx0)
        iy0 = max(ay0, by0)
        ix1 = min(ax1, bx1)
        iy1 = min(ay1, by1)

        if ix0 >= ix1 or iy0 >= iy1:
            return False

        inter = (ix1 - ix0) * (iy1 - iy0)
        area_a = a.bbox.width * a.bbox.height
        area_b = b.bbox.width * b.bbox.height
        min_area = min(area_a, area_b)

        return inter / min_area > 0.5 if min_area > 0 else False
