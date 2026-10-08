"""Unified Image Detection Engine — common raster pipeline for PDF and images.

PDF path: render page -> ImagePage -> same raster detectors
Image path: decode -> ImagePage -> same raster detectors

Vector / text detectors are PDF-specific and gracefully return [] for images.

All detectors produce PdfFieldCandidate in detection page points (bottom-left).
Fusion/Dedup/LogicalGrouping operate in that space, then final coordinates
are mapped back to original image pixels (top-left) for API output.
"""
from __future__ import annotations

import logging
import time
from typing import Any

import numpy as np

from app.adapters.image_page import ImagePage
from app.detector.config import DetectorConfig
from app.detectors.text.text_context_detector import TextContextDetector  # noqa: F401
from app.services.pdf_renderer import render_pdf_pages_to_grayscale

logger = logging.getLogger(__name__)


# IMAGE-only geometric rules and the OpenCV provider live in
# app/detectors/image/ (rules.py / opencv_provider.py). Aliases below preserve
# backward compatibility for existing importers (tests import helpers from
# app.services.image_detection). The PDF branch never touches this code.
from app.detectors.image.opencv_provider import (
    OpenCVImageFieldDetector,
    candidate_to_engine_dict,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_BOX_SNAP_TOL_PX as _IMAGE_COLOR_BOX_SNAP_TOL_PX,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_GRAD_THRESH as _IMAGE_COLOR_GRAD_THRESH,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_INSET_RATIO as _IMAGE_COLOR_INSET_RATIO,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_LINEARITY_TOL_PX as _IMAGE_COLOR_LINEARITY_TOL_PX,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MAX_INTERIOR_TO_BORDER_RATIO as _IMAGE_COLOR_MAX_INTERIOR_TO_BORDER_RATIO,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MAX_SIDE_FRAC as _IMAGE_COLOR_MAX_SIDE_FRAC,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MAX_SIZE_PT as _IMAGE_COLOR_MAX_SIZE_PT,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MAX_VERTICES as _IMAGE_COLOR_MAX_VERTICES,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_BORDER_EDGE_RATIO as _IMAGE_COLOR_MIN_BORDER_EDGE_RATIO,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_BOX_SNAP as _IMAGE_COLOR_MIN_BOX_SNAP,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_EXTENT as _IMAGE_COLOR_MIN_EXTENT,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_RECTANGULARITY as _IMAGE_COLOR_MIN_RECTANGULARITY,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_SIDE_FRAC as _IMAGE_COLOR_MIN_SIDE_FRAC,
)
from app.detectors.image.rules import (
    IMAGE_COLOR_MIN_SIDES_PRESENT as _IMAGE_COLOR_MIN_SIDES_PRESENT,
)
from app.detectors.image.rules import (
    IMAGE_CONTAIN_TOL_PT as _IMAGE_CONTAIN_TOL_PT,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_CONFIDENCE as _IMAGE_LONG_LINE_CONFIDENCE,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MAX_HEIGHT_PT as _IMAGE_LONG_LINE_MAX_HEIGHT_PT,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_ASPECT as _IMAGE_LONG_LINE_MIN_ASPECT,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_CLEARANCE_PT as _IMAGE_LONG_LINE_MIN_CLEARANCE_PT,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_ISO as _IMAGE_LONG_LINE_MIN_ISO,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_LEN_PT as _IMAGE_LONG_LINE_MIN_LEN_PT,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_SCORE as _IMAGE_LONG_LINE_MIN_SCORE,
)
from app.detectors.image.rules import (
    IMAGE_LONG_LINE_MIN_SPACE as _IMAGE_LONG_LINE_MIN_SPACE,
)
from app.detectors.image.rules import (
    IMAGE_SMALL_BOX_MAX_PT as _IMAGE_SMALL_BOX_MAX_PT,
)
from app.detectors.image.rules import (
    IMAGE_SMALL_BOX_MAX_VERTICES as _IMAGE_SMALL_BOX_MAX_VERTICES,
)
from app.detectors.image.rules import (
    IMAGE_SMALL_BOX_MIN_RECTANGULARITY as _IMAGE_SMALL_BOX_MIN_RECTANGULARITY,
)
from app.detectors.image.rules import (
    _color_edge_checkbox_candidates,
    _contour_linearity,
    _is_image_long_answer_line,
    _is_image_small_box_fp,
    _is_text_contained_in_checkbox,
    _min_rect_support,
)


# Canonical implementations live in app/detectors/image/rules.py
# (imported above; the names below are backward-compatible aliases).


class ImageDetectionEngine:
    """Common raster detection engine used by both PDF and image adapters."""

    def __init__(self, cfg: DetectorConfig | None = None) -> None:
        self.cfg = cfg or DetectorConfig()
        # Production OpenCV IMAGE provider (owns blank/dotted/checkbox raster
        # detectors + IMAGE-only rules). detect_on_pages delegates per page.
        self._opencv = OpenCVImageFieldDetector(self.cfg)
        # Legacy attribute compatibility: same instances, owned by provider.
        self._blank = self._opencv._blank
        self._dotted = self._opencv._dotted
        self._text_field = self._opencv._text_field
        self._checkbox = self._opencv._checkbox

    # ------------------------------------------------------------------
    # PDF -> ImagePage
    # ------------------------------------------------------------------
    def pdf_to_image_pages(self, pdf_bytes: bytes) -> list[ImagePage]:
        """Render PDF pages to ImagePage list using existing renderer."""
        pages: list[ImagePage] = []
        scale = self.cfg.scale
        for idx, (gray, pw_pt, ph_pt) in enumerate(render_pdf_pages_to_grayscale(pdf_bytes, self.cfg.dpi)):
            det_h, det_w = gray.shape[:2]
            # For PDF, orig == det (no resize), image is rendered at dpi
            # Page dims in pt are from renderer; detector expects same
            page = ImagePage(
                image=gray,
                orig_width=det_w,
                orig_height=det_h,
                det_width=det_w,
                det_height=det_h,
                page_index=idx,
                source_type="PDF",
                was_resized=False,
                scale_x=1.0,
                scale_y=1.0,
                detector_scale=scale,
                page_width_pt=float(pw_pt),
                page_height_pt=float(ph_pt),
                metadata={"dpi": self.cfg.dpi},
            )
            pages.append(page)
        return pages

    def image_to_pages(
        self,
        gray_orig: np.ndarray,
        gray_det: np.ndarray,
        orig_w: int,
        orig_h: int,
        det_w: int,
        det_h: int,
        was_resized: bool,
        mime: str,
        photo_transform: Any | None = None,
        photo_diag: Any | None = None,
        color_det: np.ndarray | None = None,
    ) -> list[ImagePage]:
        """Wrap a raster image as a single ImagePage."""
        scale = self.cfg.scale
        # Virtual page dimensions in pt as detectors expect: det/scale
        page_w_pt = det_w / scale
        page_h_pt = det_h / scale
        # Photo transform (Phase 3) — explicit request-local, no globals
        # Caller (detect.py) passes DecodedImage.photo_transform/diag explicitly
        # Determine processed dims and matrices for inverse mapping
        if photo_transform is not None:
            proc_w = int(getattr(photo_transform, "processed_width", orig_w) or orig_w)
            proc_h = int(getattr(photo_transform, "processed_height", orig_h) or orig_h)
            # Resize scale is processed -> det, not orig -> det
            sx = proc_w / det_w if det_w else 1.0
            sy = proc_h / det_h if det_h else 1.0
            p_mat = getattr(photo_transform, "perspective_matrix", None)
            inv_p = getattr(photo_transform, "inv_perspective_matrix", None)
            d_ang = float(getattr(photo_transform, "deskew_angle", 0.0) or 0.0)
            d_mat = getattr(photo_transform, "deskew_matrix", None)
            inv_d = getattr(photo_transform, "inv_deskew_matrix", None)
            timings = dict(getattr(photo_transform, "timings_ms", {}) or {})
        else:
            proc_w, proc_h = orig_w, orig_h
            sx = orig_w / det_w if det_w else 1.0
            sy = orig_h / det_h if det_h else 1.0
            p_mat = inv_p = None
            d_ang = 0.0
            d_mat = inv_d = None
            timings = {}
        # Build diagnostics for page metadata
        meta = {"mime": mime, "was_resized": was_resized}
        if photo_diag is not None:
            try:
                meta["photo_preprocessing"] = {
                    "orientationCorrected": bool(getattr(photo_diag, "orientationCorrected", False)),
                    "deskewApplied": bool(getattr(photo_diag, "deskewApplied", False)),
                    "deskewAngle": float(getattr(photo_diag, "deskewAngle", 0.0) or 0.0),
                    "perspectiveCorrected": bool(getattr(photo_diag, "perspectiveCorrected", False)),
                    "perspectiveConfidence": float(getattr(photo_diag, "perspectiveConfidence", 0.0) or 0.0),
                    "illuminationNormalized": bool(getattr(photo_diag, "illuminationNormalized", False)),
                    "wasResized": was_resized,
                }
                meta["photo_timings"] = timings
            except Exception:
                pass
        page = ImagePage(
            image=gray_det,
            orig_width=orig_w,
            orig_height=orig_h,
            det_width=det_w,
            det_height=det_h,
            page_index=0,
            source_type="IMAGE",
            was_resized=was_resized,
            scale_x=sx,
            scale_y=sy,
            detector_scale=scale,
            page_width_pt=page_w_pt,
            page_height_pt=page_h_pt,
            metadata=meta,
            processed_width=proc_w,
            processed_height=proc_h,
            perspective_matrix=p_mat,
            inv_perspective_matrix=inv_p,
            deskew_angle=d_ang,
            deskew_matrix=d_mat,
            inv_deskew_matrix=inv_d,
            photo_timings=timings,
            photo_diagnostics=meta.get("photo_preprocessing", {}),
            color_det=color_det,
        )
        return [page]

    # ------------------------------------------------------------------
    # Core raster detection on ImagePage list
    # ------------------------------------------------------------------
    def detect_on_pages(self, pages: list[ImagePage]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        """Run raster detectors on each ImagePage and return (fields, diagnostics).

        Fields are returned as API DTO dicts with rect in detection page points (bottom-left)
        for internal fusion; caller is responsible for coordinate back-mapping for images.
        For PDF pages, rects are already in final PDF points (bottom-left).
        """
        t0 = time.monotonic()
        all_fields_pt: list[dict[str, Any]] = []
        # Track raw counts per source for diagnostics
        raw_counts = {"OPENCV": 0, "DOTTED": 0, "CHECKBOX": 0}

        for page in pages:
            # Production OpenCV path delegates to the IMAGE candidate provider
            # (behavior-preserving move; see opencv_provider.py).
            try:
                page_cands, stats = self._opencv.detect_with_diagnostics(page)
                for c in page_cands:
                    all_fields_pt.append(candidate_to_engine_dict(c))
                raw_counts["OPENCV"] += stats.get("OPENCV", 0)
                raw_counts["DOTTED"] += stats.get("DOTTED", 0)
                raw_counts["LINEBLANK"] = raw_counts.get("LINEBLANK", 0) + stats.get("LINEBLANK", 0)
                raw_counts["CHECKBOX"] += stats.get("CHECKBOX", 0)
                raw_counts["CHECKBOX_COLOR"] = raw_counts.get("CHECKBOX_COLOR", 0) + stats.get("CHECKBOX_COLOR", 0)
                raw_counts["CHECKBOX_DROPPED_GLYPH"] = raw_counts.get("CHECKBOX_DROPPED_GLYPH", 0) + stats.get("CHECKBOX_DROPPED_GLYPH", 0)
                raw_counts["TEXT_DROPPED_IN_CHECKBOX"] = raw_counts.get("TEXT_DROPPED_IN_CHECKBOX", 0) + stats.get("TEXT_DROPPED_IN_CHECKBOX", 0)
            except Exception as e:
                logger.debug("opencv provider failed page %d: %s", page.page_index, e)

        elapsed = (time.monotonic() - t0) * 1000
        diagnostics = {
            "raster_opencv": raw_counts["OPENCV"],
            "raster_dotted": raw_counts["DOTTED"],
            "raster_lineblank": raw_counts.get("LINEBLANK", 0),
            "raster_checkbox": raw_counts["CHECKBOX"],
            "raster_total": len(all_fields_pt),
            "raster_time_ms": round(elapsed, 2),
            "image_glyph_filtered": raw_counts.get("CHECKBOX_DROPPED_GLYPH", 0),
            "image_text_in_checkbox_dropped": raw_counts.get("TEXT_DROPPED_IN_CHECKBOX", 0),
            "image_color_checkbox": raw_counts.get("CHECKBOX_COLOR", 0),
        }
        return all_fields_pt, diagnostics

    # ------------------------------------------------------------------
    # Coordinate mapping for images: pt bottom-left -> orig pixel top-left
    # ------------------------------------------------------------------
    @staticmethod
    def _apply_inverse_transforms(
        x_proc: float,
        y_proc: float,
        page: ImagePage,
    ) -> tuple[float, float]:
        """Inverse: processed (after deskew+perspective) -> original."""
        x, y = x_proc, y_proc
        # Inverse perspective first (processed was warped)
        inv_p = getattr(page, "inv_perspective_matrix", None)
        if inv_p is not None:
            try:
                # homogeneous 3x3
                p = inv_p @ np.array([x, y, 1.0], dtype=float)
                if p[2] != 0:
                    p = p / p[2]
                x, y = float(p[0]), float(p[1])
            except Exception:
                pass
        # Inverse deskew (affine 2x3)
        inv_d = getattr(page, "inv_deskew_matrix", None)
        if inv_d is not None:
            try:
                # inv_d is 2x3
                x_new = float(inv_d[0, 0] * x + inv_d[0, 1] * y + inv_d[0, 2])
                y_new = float(inv_d[1, 0] * x + inv_d[1, 1] * y + inv_d[1, 2])
                x, y = x_new, y_new
            except Exception:
                pass
        return x, y

    @staticmethod
    def map_fields_to_original(
        fields_pt: list[dict[str, Any]],
        page: ImagePage,
    ) -> list[dict[str, Any]]:
        """Map detector rects (pt bottom-left on det page) to original image pixels (top-left).

        For PDF pages this is identity (orig==det, but still bottom-left pt).
        For IMAGE pages we convert to top-left pixel space with full inverse chain:
        det -> processed (resize) -> original (inverse perspective -> inverse deskew).
        """
        if page.source_type == "PDF":
            return fields_pt

        det_w = page.det_width
        det_h = page.det_height
        orig_w = page.orig_width
        orig_h = page.orig_height
        scale = page.detector_scale
        sx = page.scale_x  # processed_w / det_w
        sy = page.scale_y
        # Fallback if no photo transform stored: sx is orig/det (legacy)
        has_photo = getattr(page, "perspective_matrix", None) is not None or abs(getattr(page, "deskew_angle", 0.0) or 0.0) > 0.01

        mapped: list[dict[str, Any]] = []
        for f in fields_pt:
            if f.get("page") != page.page_index:
                continue
            r = f.get("rect", {})
            x_pt = float(r.get("x", 0))
            y_pt = float(r.get("y", 0))
            w_pt = float(r.get("width", 0))
            h_pt = float(r.get("height", 0))

            # Pt -> det pixels (bottom-left det)
            x_det_px = x_pt * scale
            w_det_px = w_pt * scale
            h_det_px = h_pt * scale
            y_top_det_px = det_h - (y_pt + h_pt) * scale
            y_bottom_det_px = y_top_det_px + h_det_px
            x_right_det_px = x_det_px + w_det_px

            if has_photo:
                # Det -> processed (resize inverse)
                x_proc_left = x_det_px * sx
                x_proc_right = x_right_det_px * sx
                y_proc_top = y_top_det_px * sy
                y_proc_bottom = y_bottom_det_px * sy
                # Transform 4 corners through inverse chain
                corners_proc = [
                    (x_proc_left, y_proc_top),
                    (x_proc_right, y_proc_top),
                    (x_proc_right, y_proc_bottom),
                    (x_proc_left, y_proc_bottom),
                ]
                corners_orig = [ImageDetectionEngine._apply_inverse_transforms(x, y, page) for x, y in corners_proc]
                xs = [c[0] for c in corners_orig]
                ys = [c[1] for c in corners_orig]
                x_orig = min(xs)
                y_orig = min(ys)
                x_max = max(xs)
                y_max = max(ys)
                w_orig = x_max - x_orig
                h_orig = y_max - y_orig
            else:
                # Legacy: det -> orig directly (no photo transforms)
                x_orig = x_det_px * sx
                y_orig = y_top_det_px * sy
                w_orig = w_det_px * sx
                h_orig = h_det_px * sy

            # Clamp to orig bounds
            x_orig = max(0.0, min(x_orig, orig_w - 1))
            y_orig = max(0.0, min(y_orig, orig_h - 1))
            w_orig = max(1.0, min(w_orig, orig_w - x_orig))
            h_orig = max(1.0, min(h_orig, orig_h - y_orig))

            new_f = dict(f)
            new_f["rect"] = {
                "x": round(float(x_orig), 2),
                "y": round(float(y_orig), 2),
                "width": round(float(w_orig), 2),
                "height": round(float(h_orig), 2),
            }
            mapped.append(new_f)
        return mapped

    # ------------------------------------------------------------------
    # PDF-specific vector part (still needed for full PDF pipeline)
    # ------------------------------------------------------------------
    def detect_vector_for_pdf(self, pdf_bytes: bytes) -> list[dict[str, Any]]:
        """Run vector detector for PDF (not for images)."""
        try:
            from app.detectors.visual.pdf_vector_detector import PdfVectorFieldDetector
            v = PdfVectorFieldDetector(self.cfg).detect(pdf_bytes)
            out = []
            for c in v:
                out.append({
                    "page": c.pageIndex,
                    "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height},
                    "confidence": c.confidence,
                    "source": "VECTOR",
                    "type": "TEXT",
                    "candidateType": "VECTOR_LINE",
                })
            return out
        except Exception:
            return []
