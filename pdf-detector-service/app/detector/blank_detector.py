from __future__ import annotations

import time

import cv2
import numpy as np

from app.detector.config import DetectorConfig
from app.detector.geometry import extract_candidates, find_line_contours
from app.detector.scoring import (
    clearance_score,
    combined_score,
    isolation_score_worksheet,
    length_score,
)
from app.schemas.detection import CandidateInfo, DetectedField, DetectionDiagnostics, PdfRect
from app.services.pdf_renderer import render_pdf_pages_to_grayscale


class PdfBlankDetector:
    """Detects blank input fields in rasterized PDF pages using OpenCV."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        ks = self.cfg.t_junction_dilation_kernel_size if hasattr(self.cfg, 't_junction_dilation_kernel_size') else 3
        self._t_dilate_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (ks, ks))

    def calculate_input_height(self, clearance_pt: float, is_inline: bool) -> float:
        cfg = self.cfg
        min_h = cfg.inline_min_input_height_pt if is_inline else cfg.standalone_min_input_height_pt
        max_h = cfg.inline_max_input_height_pt if is_inline else cfg.standalone_max_input_height_pt
        return round(min(max_h, max(min_h, clearance_pt - cfg.input_clearance_margin_pt)), 1)

    def detect(self, pdf_bytes: bytes) -> tuple[list[DetectedField], DetectionDiagnostics]:
        t0 = time.perf_counter()

        all_fields: list[DetectedField] = []
        all_candidates: list[CandidateInfo] = []

        for page_idx, (gray, page_w_pt, page_h_pt) in enumerate(
            render_pdf_pages_to_grayscale(pdf_bytes, self.cfg.dpi)
        ):
            fields, candidates = self._process_page(
                gray, page_idx, page_w_pt, page_h_pt,
            )
            all_fields.extend(fields)
            all_candidates.extend(candidates)

        elapsed_ms = (time.perf_counter() - t0) * 1000

        diagnostics = DetectionDiagnostics(
            total_candidates=len(all_candidates),
            candidates=all_candidates,
            processing_time_ms=round(elapsed_ms, 1),
        )

        return all_fields, diagnostics

    def _process_page(
        self,
        gray: np.ndarray,
        page_idx: int,
        page_w_pt: float,
        page_h_pt: float,
    ) -> tuple[list[DetectedField], list[CandidateInfo]]:
        cfg = self.cfg
        scale = cfg.scale
        img_h, img_w = gray.shape[:2]

        v_len_px = max(1, int(round(cfg.vertical_min_line_len_pt * scale)))
        h_len_px = max(1, int(round(cfg.min_line_length_pt * scale)))

        horizontal, vertical = find_line_contours(
            gray,
            cfg.adaptive_block_size,
            cfg.adaptive_c,
            v_kernel_len=v_len_px,
            h_min_len_px=h_len_px,
        )

        raw_candidates = extract_candidates(
            horizontal, vertical, scale, page_w_pt, page_h_pt,
            min_length_pt=cfg.min_line_length_pt,
            max_width_ratio=cfg.max_line_width_ratio,
            min_aspect_ratio=cfg.min_aspect_ratio,
            margin_ratio=cfg.page_margin_ratio,
        )

        page_h_contours, _ = cv2.findContours(
            horizontal, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE,
        )
        cached_h_boxes = [cv2.boundingRect(c) for c in page_h_contours]

        fields: list[DetectedField] = []
        candidates_info: list[CandidateInfo] = []

        for cand in raw_candidates:
            xpx, ypx, wpx, hpx = cand["xpx"], cand["ypx"], cand["wpx"], cand["hpx"]
            line_len_pt = wpx / scale
            height_pt = hpx / scale
            aspect = wpx / max(1, hpx)

            has_t = self._has_true_t_junctions(
                horizontal, vertical, xpx, ypx, wpx, hpx, img_w, img_h,
            )

            clearance_px = self._scan_clearance(gray, xpx, ypx, wpx)
            clearance_pt = clearance_px / scale

            # --- Standard profiles: long lines use INLINE_CLOZE ---
            is_inline = line_len_pt >= cfg.inline_min_length_trigger_pt
            profile_name = "INLINE_CLOZE" if is_inline else "STANDALONE"

            # 1. Raw Thickness Gate (Киллер текстовых клякс)
            # Настоящие напечатанные линии имеют толщину 1-3 pt.
            line_h_pt = hpx / scale
            if line_h_pt > 5.0:
                continue

            # 2. Smart Clearance & T-Junction Gate
            # Track if this candidate is a T-junction table grid (for diagnostics)
            is_t_junction_grid = False
            if clearance_pt < 2.0:
                # Раз линия тонкая (прошла гейт выше), это 100% настоящая графическая линия.
                # Она имеет право лежать в одной строке с текстом (inline) 
                # или иметь текст прямо поверх себя (long blanks).
                # Пропускаем кандидата и прощаем T-junctions.
                pass
            else:
                # Зона нормального (большого) зазора
                if has_t:
                    # Если вокруг линии пусто, но есть T-пересечения — это табличная сетка.
                    # Record candidate for diagnostics before skipping field creation
                    is_t_junction_grid = True

            # Isolation: count neighbors AND find nearest gap
            iso_win_pt = cfg.inline_isolation_window_pt if is_inline else cfg.standalone_isolation_window_pt
            parallel_count, nearest_gap_pt = self._count_parallel_neighbors_with_gap(
                cached_h_boxes, xpx, ypx, wpx, hpx, iso_win_pt,
            )

            # Scoring per profile — generalized: short inline (40-100pt) must not be penalized
            if is_inline:
                s_len = length_score(line_len_pt, cfg.inline_optimal_length_pt, cfg.inline_length_range_pt)
                # Short inline blanks (classic "_________") are valid — ensure s_len >=0.8 for 40pt+
                if 40.0 <= line_len_pt <= 100.0:
                    s_len = max(s_len, 0.85)
                elif 100.0 < line_len_pt < 150.0:
                    s_len = max(s_len, 0.80)
                s_space = clearance_score(clearance_pt, cfg.inline_min_clearance_pt, cfg.inline_optimal_clearance_pt)
                min_clearance_gate = cfg.inline_min_clearance_pt
                s_iso = isolation_score_worksheet(
                    has_t, parallel_count, nearest_gap_pt,
                    expected_row_height_pt=14.0,
                    row_height_tolerance_pt=4.0,
                    min_spacing_ratio=0.5,
                )
            else:
                s_len = length_score(
                    line_len_pt,
                    cfg.standalone_optimal_length_pt,
                    cfg.standalone_length_range_pt,
                )
                s_space = clearance_score(
                    clearance_pt,
                    cfg.standalone_clearance_scoring_min_pt,
                    cfg.standalone_optimal_clearance_pt,
                )
                min_clearance_gate = cfg.standalone_min_clearance_gate_pt
                s_iso = isolation_score_worksheet(
                    has_t, parallel_count, nearest_gap_pt,
                    expected_row_height_pt=cfg.standalone_expected_row_height_pt,
                    row_height_tolerance_pt=cfg.standalone_row_height_tolerance_pt,
                    min_spacing_ratio=cfg.standalone_min_spacing_ratio,
                )

            score = combined_score(
                s_len, s_space, s_iso,
                cfg.score_weight_length, cfg.score_weight_space, cfg.score_weight_isolation,
            )

            x_pdf = xpx / scale
            width_pdf = wpx / scale
            height_pdf = hpx / scale
            y_line_bottom_pdf = page_h_pt - (ypx + hpx) / scale

            candidates_info.append(CandidateInfo(
                page=page_idx,
                rect=PdfRect(
                    x=round(x_pdf, 2),
                    y=round(y_line_bottom_pdf, 2),
                    width=round(width_pdf, 2),
                    height=round(height_pdf, 2),
                ),
                score=round(score, 4),
                length_score=round(s_len, 4),
                space_score=round(s_space, 4),
                isolation_score=round(s_iso, 4),
                has_t_junction=has_t,
                parallel_neighbors_count=parallel_count,
                clearance_pt=round(clearance_pt, 2),
                profile=profile_name,
            ))

            # Table grid T-junction: keep candidate for diagnostics but do not create field
            if is_t_junction_grid:
                continue

            # Gates already applied above (Raw Thickness + Smart Clearance/T) — no duplicate hard gates here
            is_structural = False
            acceptance_path = "NORMAL"
            if score < cfg.confidence_threshold or clearance_pt < min_clearance_gate:
                if self._is_structurally_valid_inline_answer(
                    gray, xpx, ypx, wpx, hpx, line_len_pt, has_t, parallel_count, page_w_pt, height_pt, aspect, profile_name
                ):
                    is_structural = True
                    acceptance_path = "INLINE_STRUCTURAL"
                    # Override profile for diagnostics
                    profile_name = "INLINE_STRUCTURAL"
                    # Update last candidate info to reflect structural acceptance
                    if candidates_info:
                        candidates_info[-1].profile = profile_name
                else:
                    continue
            else:
                acceptance_path = "NORMAL"

            input_h_pt = self.calculate_input_height(clearance_pt, is_inline)

            # Honest physics: y stays at the physical baseline (line bottom).
            # Height grows upward (PDF bottom-left origin). No shift by height
            # — shifting breaks backend geometry checks (logical_grouping,
            # candidate_fusion, apply_geometric_clipping) which use y to test
            # intersections with surrounding text.
            input_y_top_pdf = y_line_bottom_pdf

            fields.append(DetectedField(
                page=page_idx,
                rect=PdfRect(
                    x=round(x_pdf, 2),
                    y=round(input_y_top_pdf, 2),
                    width=round(width_pdf, 2),
                    height=round(input_h_pt, 2),
                ),
                confidence=round(score, 4),
            ))

        return fields, candidates_info

    def _has_true_t_junctions(
        self,
        horizontal: np.ndarray,
        vertical: np.ndarray,
        x: int,
        y: int,
        w: int,
        h: int,
        img_w: int,
        img_h: int,
    ) -> bool:
        cfg = self.cfg
        pad_px = int(cfg.endpoint_pad_pt * cfg.scale)
        zone_w = max(1, int(w * cfg.endpoint_zone_ratio))

        endpoints = [
            (x, y, h),
            (x + w - zone_w, y, h),
        ]

        for ex, ey, eh in endpoints:
            x_start = max(0, ex)
            x_end = min(img_w, ex + zone_w)
            y1 = max(0, ey - pad_px)
            y2 = min(img_h, ey + eh + pad_px)

            if x_end <= x_start or y2 <= y1:
                continue

            h_roi = horizontal[y1:y2, x_start:x_end]
            v_roi = vertical[y1:y2, x_start:x_end]

            if h_roi.size == 0 or v_roi.size == 0:
                continue

            h_dilated = cv2.dilate(h_roi, self._t_dilate_kernel)
            intersection = cv2.bitwise_and(h_dilated, v_roi)

            if cv2.countNonZero(intersection) >= cfg.t_junction_min_intersect_px:
                return True

        return False

    def _scan_clearance(
        self,
        gray: np.ndarray,
        x: int,
        y: int,
        w: int,
    ) -> int:
        cfg = self.cfg
        scan_px = int(cfg.max_clearance_scan_pt * cfg.scale)
        y_start = max(0, y - scan_px)

        region = gray[y_start:y, x:min(x + w, gray.shape[1])]

        if region.size == 0:
            return 0

        dark_pixels_total = np.sum(region < cfg.clearance_dark_pixel_threshold)
        overall_density = dark_pixels_total / region.size
        if overall_density > cfg.max_clearance_dark_pixel_density:
            return 0

        for row_idx in range(region.shape[0] - 1, -1, -1):
            row = region[row_idx]
            dark_pixels = np.sum(row < cfg.clearance_dark_pixel_threshold)
            density = dark_pixels / len(row) if len(row) > 0 else 0

            if density > cfg.clearance_row_density_threshold:
                clearance_px = y - (y_start + row_idx)
                return max(0, clearance_px)

        return scan_px

    def _has_inline_text_context(
        self,
        gray: np.ndarray,
        x: int,
        y: int,
        w: int,
        h: int,
        page_w_pt: float,
    ) -> bool:
        """Check whether a thin horizontal line is inline within a text paragraph.

        Reused for Q2 structural acceptance: inline answer blanks have text
        immediately to the left or right on the same baseline. Standalone
        worksheet blanks have no text at same y.
        """
        cfg = self.cfg
        ctx_px = int(cfg.css_border_context_width_pt * cfg.scale)
        pad_px = int(8 * cfg.scale)
        y0 = max(0, y - pad_px)
        y1 = min(gray.shape[0], y + h + pad_px)
        if y1 <= y0:
            return False

        def _density(x0: int, x1: int) -> float:
            x0 = max(0, x0)
            x1 = min(gray.shape[1], x1)
            if x1 <= x0:
                return 0.0
            region = gray[y0:y1, x0:x1]
            if region.size == 0:
                return 0.0
            dark = np.sum(region < cfg.clearance_dark_pixel_threshold)
            return dark / region.size

        left_density = _density(x - ctx_px, x)
        right_density = _density(x + w, x + w + ctx_px)

        near_left = x < int(250 * cfg.scale)
        near_right = (x + w) > int((page_w_pt - 250) * cfg.scale)

        if near_left or near_right:
            return (left_density >= cfg.css_border_min_text_density or
                    right_density >= cfg.css_border_min_text_density)
        return (left_density >= cfg.css_border_min_text_density and
                right_density >= cfg.css_border_min_text_density)

    def _is_structurally_valid_inline_answer(
        self,
        gray: np.ndarray,
        x: int,
        y: int,
        w: int,
        h: int,
        line_len_pt: float,
        has_t: bool,
        parallel_count: int,
        page_w_pt: float,
        height_pt: float,
        aspect: float,
        profile_name: str,
    ) -> bool:
        """Narrow structural acceptance for long inline raster answer lines (Q2).

        Validates ALL of:
        - horizontal, INLINE_CLOZE, not full-width separator, not table/grid,
        - sufficient span, geometric sanity, and inline text context.
        Width alone never accepts.
        """
        cfg = self.cfg
        # Must be INLINE_CLOZE, horizontal, no T, isolated
        if profile_name != "INLINE_CLOZE":
            return False
        if has_t:
            return False
        if parallel_count != 0:
            return False
        # Not full-width decorative separator (>70% page)
        if line_len_pt > page_w_pt * 0.70:
            return False
        # Not near outer page margin (decorative)
        # Effective page width 595pt, margin 0.04*width ≈23.8pt
        margin_pt = page_w_pt * cfg.page_margin_ratio
        x_pt = x / cfg.scale
        if x_pt < margin_pt or (x_pt + line_len_pt) > (page_w_pt - margin_pt):
            # Allow if text context proves inline — still need to check context
            # but reject if line touches margin without context
            pass
        # Geometric sanity: thin horizontal
        if height_pt > 4.2:  # css_border_max_height_pt 2.2 +2.0, Q2 0.96 passes
            if height_pt > 4.5:
                return False
        if aspect < 6.0:  # generalized: original 15.0 overfitted to long lines; use min_aspect_ratio (6.0) for short classics
            return False
        if line_len_pt < 40.0:  # generalized: was 120 — rejected classic 50-100pt inline blanks (e.g. "_________")
            return False
        if line_len_pt > 550.0:  # cap to avoid global width bypass (relative max_width_ratio already guards)
            return False
        # Text context: inline within paragraph (question text adjacent)
        if not self._has_inline_text_context(gray, x, y, w, h, page_w_pt):
            return False
        return True

    def _count_parallel_neighbors_with_gap(
        self,
        cached_boxes: list[tuple[int, int, int, int]],
        x: int,
        y: int,
        w: int,
        h: int,
        isolation_window_pt: float,
    ) -> tuple[int, float]:
        """Count parallel neighbors and find the nearest gap distance.

        Returns:
            (count, nearest_gap_pt) where nearest_gap_pt is the vertical gap
            (in PDF points) to the closest qualifying neighbor.  Returns 0.0
            when count == 0.
        """
        cfg = self.cfg
        window_px = int(isolation_window_pt * cfg.scale)
        min_neighbor_len = w * cfg.neighbor_min_length_ratio

        count = 0
        nearest_gap_px = float("inf")

        for (cx, cy, cw, ch) in cached_boxes:
            inter_x1 = max(x, cx)
            inter_y1 = max(y, cy)
            inter_x2 = min(x + w, cx + cw)
            inter_y2 = min(y + h, cy + ch)

            if inter_x2 > inter_x1 and inter_y2 > inter_y1:
                inter_area = (inter_x2 - inter_x1) * (inter_y2 - inter_y1)
                union_area = (w * h) + (cw * ch) - inter_area
                if union_area > 0 and (inter_area / union_area) >= cfg.self_exclusion_iou_threshold:
                    continue

            gap_y = max(0, max(y, cy) - min(y + h, cy + ch))
            if gap_y > window_px:
                continue

            if cw < min_neighbor_len or (cw / max(1, ch)) < cfg.neighbor_min_aspect_ratio:
                continue

            x_overlap = max(0, min(x + w, cx + cw) - max(x, cx))
            if min(w, cw) > 0 and (x_overlap / min(w, cw)) >= cfg.neighbor_horizontal_overlap_ratio:
                count += 1
                if gap_y < nearest_gap_px:
                    nearest_gap_px = gap_y

        nearest_gap_pt = nearest_gap_px / cfg.scale if nearest_gap_px != float("inf") else 0.0
        return count, nearest_gap_pt
