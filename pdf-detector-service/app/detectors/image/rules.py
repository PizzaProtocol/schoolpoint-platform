"""IMAGE-only universal validation rules (moved from image_detection engine).

Rationale: these rules apply ONLY to the IMAGE branch of POST
/api/detect-fields. The PDF branch uses DetectorService exclusively, so every
helper below is PDF-safe by construction. All rules are geometry/structure
based — no document, filename, text-content or coordinate specific cases.

app/services/image_detection.py re-exports the public names for backward
compatibility (existing tests import them from there).
"""
from __future__ import annotations

import logging
import math
from typing import Any

import cv2
import numpy as np

from app.detectors.base import PdfFieldCandidate
from app.schemas.detection import PdfRect

logger = logging.getLogger(__name__)


# ----------------------------------------------------------------------
# Long answer lines (e.g. 200pt+) score length_score=0 against the
# inline optimum (70pt ± 90) and land at combined 0.65 < 0.70, so the
# shared PdfBlankDetector drops them. PDF recovers such lines via
# vector/text/underscore paths; IMAGE has only raster detectors, hence
# a systematic TEXT false-negative. Recover candidates that failed
# ONLY on length while space/isolation/geometry are strong.
# ----------------------------------------------------------------------
IMAGE_LONG_LINE_MIN_LEN_PT = 150.0
IMAGE_LONG_LINE_MIN_SCORE = 0.50
IMAGE_LONG_LINE_MIN_SPACE = 0.80
IMAGE_LONG_LINE_MIN_ISO = 0.80
IMAGE_LONG_LINE_MIN_CLEARANCE_PT = 8.0
IMAGE_LONG_LINE_MAX_HEIGHT_PT = 4.0
IMAGE_LONG_LINE_MIN_ASPECT = 6.0
IMAGE_LONG_LINE_CONFIDENCE = 0.75

# Small closed glyph loops (letters O/0/e/a, bullets) pass the shared
# raster checkbox gates at ~5-7pt. Real checkbox borders are straight
# 4-sided hollow squares with high rectangularity; glyph curves
# approximate to many vertices with lower rectangularity. Require the
# full hollow-quadrilateral signature for small boxes.
IMAGE_SMALL_BOX_MAX_PT = 10.0
IMAGE_SMALL_BOX_MAX_VERTICES = 6
IMAGE_SMALL_BOX_MIN_RECTANGULARITY = 0.85

# When a checkbox border fragment is picked up as a horizontal TEXT
# line, both candidates describe one physical square. CHECKBOX wins;
# the contained TEXT line is dropped. Tolerance is geometric only.
IMAGE_CONTAIN_TOL_PT = 2.0


def image_effective_scale(det_width: int, det_height: int, cfg: Any) -> float:
    """Physical px->pt scale of an uploaded raster.

    Rasters carry no DPI metadata. cfg.scale describes the PDF render only
    (dpi=150), so reusing it for an image of unknown resolution makes every
    object measure ~2x larger in pt on a 300dpi upload. The pt thresholds are
    written against a page of image_ref_page_long_pt, so derive the scale from
    the longer side of the detection raster (orientation-agnostic).
    """
    try:
        if int(det_width) <= 0 or int(det_height) <= 0:
            return float(getattr(cfg, "scale", 1.0) or 1.0)
        long_side = int(det_height) if int(det_height) >= int(det_width) else int(det_width)
        return float(long_side) / float(cfg.image_ref_page_long_pt)
    except Exception:
        return float(getattr(cfg, "scale", 1.0) or 1.0)


def _is_image_long_answer_line(cand: Any, cfg: Any, page_w_pt: float) -> bool:
    """IMAGE-only recovery predicate for long raster answer lines."""
    try:
        if getattr(cand, "profile", "") != "INLINE_CLOZE":
            return False
        score = float(getattr(cand, "score", 0.0))
        if not (IMAGE_LONG_LINE_MIN_SCORE <= score < float(cfg.confidence_threshold)):
            return False
        if float(getattr(cand, "length_score", 1.0)) > 0.05:
            return False
        if float(getattr(cand, "space_score", 0.0)) < IMAGE_LONG_LINE_MIN_SPACE:
            return False
        if float(getattr(cand, "isolation_score", 0.0)) < IMAGE_LONG_LINE_MIN_ISO:
            return False
        if bool(getattr(cand, "has_t_junction", True)):
            return False
        if int(getattr(cand, "parallel_neighbors_count", 1)) != 0:
            return False
        if float(getattr(cand, "clearance_pt", 0.0)) < IMAGE_LONG_LINE_MIN_CLEARANCE_PT:
            return False
        rect = getattr(cand, "rect", None)
        if rect is None:
            return False
        w, h = float(rect.width), float(rect.height)
        if w < IMAGE_LONG_LINE_MIN_LEN_PT:
            return False
        if w < float(cfg.min_line_length_pt):
            return False
        if w > float(cfg.max_line_width_ratio) * float(page_w_pt):
            return False
        if h <= 0 or h > IMAGE_LONG_LINE_MAX_HEIGHT_PT:
            return False
        if (w / h) < IMAGE_LONG_LINE_MIN_ASPECT:
            return False
        return True
    except Exception:
        return False


def _is_image_small_box_fp(cand: Any, cfg: Any = None, gate_scale: float | None = None) -> bool:
    """IMAGE-only false-positive predicate for glyph loops vs checkboxes.

    Sizes are compared in PHYSICAL pt. Candidate rects travel in the nominal
    cfg.scale space (contract for map_fields_to_original), so when the input
    raster is denser than cfg.scale the rect is first converted back:
    physical_pt = rect_pt * cfg.scale / gate_scale.
    """
    try:
        w = float(cand.rect.width)
        h = float(cand.rect.height)
        if gate_scale and cfg is not None and gate_scale > 0:
            ratio = float(getattr(cfg, "scale", 0.0) or 0.0) / float(gate_scale)
            w *= ratio
            h *= ratio
        if min(w, h) >= IMAGE_SMALL_BOX_MAX_PT:
            return False
        meta = cand.metadata or {}
        approx = int(meta.get("approx_vertices", 4))
        rectangularity = float(meta.get("rectangularity", 1.0))
        has_child = bool(meta.get("has_child", False))
        # Real small checkbox: hollow quadrilateral with crisp corners.
        if has_child and approx <= IMAGE_SMALL_BOX_MAX_VERTICES and rectangularity >= IMAGE_SMALL_BOX_MIN_RECTANGULARITY:
            return False
        return True
    except Exception:
        return False


# ----------------------------------------------------------------------
# IMAGE-ONLY color/edge-aware checkbox source.
#
# Why it exists: the shared grayscale raster path binarizes with adaptive
# threshold + MORPH_OPEN(3x3), which erases 1px thin, light or
# anti-aliased borders (e.g. light-green/gray JPEG checkbox outlines).
# Such boxes never reach contour filtering — a systematic false negative
# for the whole class "thin / light / colored hollow rectangle".
#
# What it does (color-agnostic, no hue/RGB ranges, no document knowledge):
#   edge energy = Canny(luminance) OR Canny(saturation) OR Canny(chroma),
#   where chroma = per-pixel max(R,G,B)-min(R,G,B). A light-green border
#   has weak luminance contrast but strong saturation/chroma contrast;
#   a gray border has weak chroma but luminance contrast. The OR covers
#   the class without naming any color.
#   Contours are validated by the same universal geometry as the gray
#   path (size/aspect/rectangularity/quadrilateral/hollow), with the
#   hollow+quadrilateral gates applied at ALL sizes (stricter than the
#   gray path) because this source is more permissive at threshold stage.
#   Glyph protection (_is_image_small_box_fp) applies unchanged.
# ----------------------------------------------------------------------

IMAGE_COLOR_MIN_RECTANGULARITY = 0.70
IMAGE_COLOR_MAX_VERTICES = 8
IMAGE_COLOR_MIN_BORDER_EDGE_RATIO = 0.03
IMAGE_COLOR_MAX_INTERIOR_TO_BORDER_RATIO = 0.50
IMAGE_COLOR_INSET_RATIO = 0.25
# Straight-edge linearity (diagnostic only): fraction of contour points
# within snap tolerance of the approximated polygon. Kept in metadata;
# acceptance uses the stabler minAreaRect support gates below because
# approxPolyDP can degenerate on noisy thin borders.
IMAGE_COLOR_LINEARITY_TOL_PX = 1.5
# Unified quadrilateral support (acceptance): contour vs its minimum-area
# rectangle. A (rounded-)rectangular loop is present along its rect sides;
# JPEG/blur may fragment one side, so at least three of four sides must be
# substantially present (per-side point fraction), plus overall snap.
# Calibrated: sharp/rounded boxes snap 1.00 with 4/4 sides >=0.19 (a
# square carries ~0.25 per side; each point votes for its nearest side
# only, so corner points are not double-counted). Fragmented/blurred
# boxes keep 3/4 sides substantially present. A dominant straight run
# (glyph stem, line fragment) breaks the balance: D peaks above 0.30 on
# its stem (snap 0.89, extent 0.94 — all other gates pass, this one
# kills it), while true squares stay at ~0.25.
# O/C/circle die earlier (snap 0.62/0.37/0.47); heavy-blur rounded boxes
# bottom out at snap 0.665, which sets the floor.
# Pure contour geometry — no color, size or document knowledge.
# Gradient-magnitude floor (IMAGE-only, 8-bit gradient units): catches
# faint coherent ridges missed by Canny hysteresis under heavy blur or
# low contrast. Deliberately low; selectivity comes from geometry.
IMAGE_COLOR_GRAD_THRESH = 12.0
# Raster bbox halo headroom (IMAGE-only): blur/anti-aliasing inflates a
# raster box by ~2px total (~1-2pt at 150dpi; measured 38.4pt true object
# as 40.3pt). The shared 40pt cap is kept untouched for the gray/PDF path;
# the color path allows 50pt. Still kills tables/borders/decorative rects
# (2-10x larger; covered by table/border/decorative negative fixtures).
IMAGE_COLOR_MAX_SIZE_PT = 50.0
IMAGE_COLOR_MIN_EXTENT = 0.80
IMAGE_COLOR_MIN_BOX_SNAP = 0.65
IMAGE_COLOR_MIN_SIDES_PRESENT = 3
IMAGE_COLOR_MIN_SIDE_FRAC = 0.19
IMAGE_COLOR_MAX_SIDE_FRAC = 0.30
IMAGE_COLOR_BOX_SNAP_TOL_PX = 2.0


def _min_rect_support(cnt: np.ndarray) -> tuple[float, float, list[float]]:
    """Extent, box-snap and per-side fractions vs minimum-area rectangle.

    A closed (rounded-)rectangular loop fills its min rect (extent) and is
    present along its sides. Curved glyphs bulge away from at least two
    sides. Pure contour geometry.

    Each contour point votes for exactly ONE side (its nearest), so the
    four fractions sum to box-snap (<= 1.0). The previous overlapping
    assignment double-counted corner points on two sides, inflating every
    fraction: a perfect small square scored 0.31/side and collided with
    the MAX_SIDE_FRAC anti-glyph gate (a true square carries 0.25/side).
    Exclusive assignment restores the metric's meaning without moving any
    threshold: squares score ~0.25, glyph stems still dominate one side.
    """
    try:
        rect = cv2.minAreaRect(cnt)
        box = np.array(cv2.boxPoints(rect), dtype=float)
        (_, _), (rw, rh), _ = rect
        if rw <= 0 or rh <= 0:
            return 0.0, 0.0, [0.0, 0.0, 0.0, 0.0]
        area = float(cv2.contourArea(cnt))
        extent = area / (rw * rh)
        pts = cnt.reshape(-1, 2).astype(float)
        if len(pts) == 0:
            return 0.0, 0.0, [0.0, 0.0, 0.0, 0.0]
        seg_a = box
        seg_b = np.roll(box, -1, axis=0)
        ab = seg_b - seg_a
        denom = np.einsum("ij,ij->i", ab, ab) + 1e-9
        diff = pts[:, None, :] - seg_a[None, :, :]
        t = np.clip(np.einsum("psj,sj->ps", diff, ab) / denom[None, :], 0.0, 1.0)
        proj = seg_a[None, :, :] + t[:, :, None] * ab[None, :, :]
        dist = np.linalg.norm(pts[:, None, :] - proj, axis=2)
        snap = float((dist.min(axis=1) <= IMAGE_COLOR_BOX_SNAP_TOL_PX).mean())
        # Exclusive nearest-side vote: corner points belong to one side
        # only (see docstring). Keeps fractions comparable across shapes.
        nearest_side = dist.argmin(axis=1)
        snapped = dist.min(axis=1) <= IMAGE_COLOR_BOX_SNAP_TOL_PX
        side_fracs = [float(((nearest_side == i) & snapped).mean()) for i in range(4)]
        return float(extent), snap, side_fracs
    except Exception:
        return 0.0, 0.0, [0.0, 0.0, 0.0, 0.0]


def _contour_linearity(cnt: np.ndarray, poly: np.ndarray) -> float:
    """Fraction of contour points snapping to the approximated polygon.

    Diagnostic only (approxPolyDP can degenerate on noisy thin borders);
    acceptance uses _min_rect_support. Pure contour geometry.
    """
    try:
        pts = cnt.reshape(-1, 2).astype(float)
        vertices = poly.reshape(-1, 2).astype(float)
        if len(pts) == 0 or len(vertices) < 3:
            return 0.0
        seg_a = vertices
        seg_b = np.roll(vertices, -1, axis=0)
        ab = seg_b - seg_a
        denom = np.einsum("ij,ij->i", ab, ab) + 1e-9
        # Broadcast: (P,1,2) against (S,2)
        diff = pts[:, None, :] - seg_a[None, :, :]
        t = np.clip(np.einsum("psj,sj->ps", diff, ab) / denom[None, :], 0.0, 1.0)
        proj = seg_a[None, :, :] + t[:, :, None] * ab[None, :, :]
        dist = np.linalg.norm(pts[:, None, :] - proj, axis=2).min(axis=1)
        return float((dist <= IMAGE_COLOR_LINEARITY_TOL_PX).mean())
    except Exception:
        return 0.0


def _color_edge_checkbox_candidates(
    color_det: np.ndarray,
    page_idx: int,
    page_w_pt: float,
    page_h_pt: float,
    cfg: Any,
    gate_scale: float | None = None,
) -> list[Any]:
    """IMAGE-only edge-based checkbox candidates from the RGB det image.

    gate_scale is the physical px->pt scale of color_det (see
    image_effective_scale). Size gates run in physical pt; the emitted rect
    stays in the nominal cfg.scale space required by map_fields_to_original.
    """
    try:
        if color_det is None or color_det.ndim != 3 or color_det.shape[2] != 3:
            return []
        h_img, w_img = color_det.shape[:2]
        if h_img <= 0 or w_img <= 0:
            return []
        scale = float(cfg.scale)
        gate = float(gate_scale) if gate_scale and gate_scale > 0 else scale
        rgb = color_det if color_det.dtype == np.uint8 else color_det.astype(np.uint8)

        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        saturation = hsv[:, :, 1]
        chroma = rgb.max(axis=2).astype(np.int16) - rgb.min(axis=2).astype(np.int16)
        chroma = np.clip(chroma, 0, 255).astype(np.uint8)

        e_gray = cv2.Canny(gray, 40, 120)
        e_sat = cv2.Canny(saturation, 30, 90)
        e_chroma = cv2.Canny(chroma, 30, 90)
        edges = cv2.bitwise_or(e_gray, cv2.bitwise_or(e_sat, e_chroma))

        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel, iterations=1)
        # NOTE: no MORPH_OPEN — it deletes the 1px thin borders we look for.

        # Faint-but-coherent borders (heavy blur / low contrast / strong
        # JPEG) fall below Canny hysteresis yet keep a connected gradient
        # ridge. A SEPARATE low gradient-magnitude map (luminance +
        # saturation, color-agnostic 8-bit units) is contoured
        # independently: OR-ing it into the Canny map would corrupt clean
        # topology (thick ridges merge neighbours). Union happens at the
        # candidate level with IoU dedup below; FP protection stays in
        # the unchanged geometric gates.
        edge_maps = [edges]
        try:
            gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
            gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
            gm_gray = np.sqrt(gx * gx + gy * gy)
            sx = cv2.Sobel(saturation, cv2.CV_32F, 1, 0, ksize=3)
            sy = cv2.Sobel(saturation, cv2.CV_32F, 0, 1, ksize=3)
            gm_sat = np.sqrt(sx * sx + sy * sy)
            gm = np.maximum(gm_gray, gm_sat)
            _, gm_bin = cv2.threshold(gm, IMAGE_COLOR_GRAD_THRESH, 255, cv2.THRESH_BINARY)
            gm_closed = cv2.morphologyEx(gm_bin.astype(np.uint8), cv2.MORPH_CLOSE, kernel, iterations=1)
            edge_maps.append(gm_closed)
        except Exception as e:
            logger.debug("gradmag edge layer failed: %s", e)

        # Each representation is contoured AND validated on its OWN map:
        # testing a gradmag contour against the Canny map (or vice versa)
        # would fail faint borders that only one representation sees.
        jobs: list[tuple[Any, Any, Any]] = []
        for em in edge_maps:
            try:
                cnts, hier = cv2.findContours(em, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)
            except Exception:
                continue
            if not cnts or hier is None:
                continue
            jobs.append((cnts, hier[0], em))

        if not jobs:
            return []

        min_rect = max(IMAGE_COLOR_MIN_RECTANGULARITY, float(cfg.checkbox_min_rectangularity))
        out: list[Any] = []
        for cnts, hier, edges in jobs:
            for idx, cnt in enumerate(cnts):
                node = hier[idx] if idx < len(hier) else None
                if node is None:
                    continue
                try:
                    parent = int(node[3])
                except Exception:
                    parent = -1
                if parent != -1:
                    continue  # holes evaluated via their outer contour
                try:
                    has_child = int(node[2]) != -1
                except Exception:
                    has_child = False
                try:
                    area_cnt = float(cv2.contourArea(cnt))
                except Exception:
                    continue
                if area_cnt < 10:
                    continue
                x, y, w, hh = cv2.boundingRect(cnt)
                w_pt = w / scale
                h_pt = hh / scale
                # Physical size gates — scale-aware so a raster denser than
                # cfg.scale is measured in true pt, not inflated pt.
                w_gate = w / gate
                h_gate = hh / gate
                if w_gate < float(cfg.checkbox_min_size_pt) or w_gate > IMAGE_COLOR_MAX_SIZE_PT:
                    continue
                if h_gate < float(cfg.checkbox_min_size_pt) or h_gate > IMAGE_COLOR_MAX_SIZE_PT:
                    continue
                if hh == 0:
                    continue
                aspect = w / hh
                if aspect < float(cfg.checkbox_min_aspect_ratio) or aspect > float(cfg.checkbox_max_aspect_ratio):
                    continue
                bbox_area = w * hh
                rectangularity = area_cnt / bbox_area if bbox_area > 0 else 0.0
                if rectangularity < min_rect:
                    continue
                try:
                    peri = cv2.arcLength(cnt, True)
                    approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
                    n_vertices = len(approx)
                except Exception:
                    continue
                if n_vertices > IMAGE_COLOR_MAX_VERTICES:
                    continue
                # Unified quadrilateral support: rounded rectangles (7-8 approx
                # vertices) are present along >=3 min-rect sides; glyph curves
                # (O/0/D/C, circle) miss at least three sides (D keeps only 1).
                extent, box_snap, side_fracs = _min_rect_support(cnt)
                sides_present = sum(1 for s in side_fracs if s >= IMAGE_COLOR_MIN_SIDE_FRAC)
                if extent < IMAGE_COLOR_MIN_EXTENT:
                    continue
                if box_snap < IMAGE_COLOR_MIN_BOX_SNAP:
                    continue
                if sides_present < IMAGE_COLOR_MIN_SIDES_PRESENT:
                    continue
                if max(side_fracs) > IMAGE_COLOR_MAX_SIDE_FRAC:
                    continue
                weakest_side = min(side_fracs) if side_fracs else 0.0
                linearity = _contour_linearity(cnt, approx)

                # Hollow + continuity test on the edge map (vectorized slices).
                try:
                    y0 = max(0, y)
                    y1 = min(edges.shape[0], y + hh)
                    x0 = max(0, x)
                    x1 = min(edges.shape[1], x + w)
                    if y1 <= y0 or x1 <= x0:
                        continue
                    roi = edges[y0:y1, x0:x1]
                    ix = int(round(w * IMAGE_COLOR_INSET_RATIO))
                    iy = int(round(hh * IMAGE_COLOR_INSET_RATIO))
                    if 2 * ix >= w or 2 * iy >= hh:
                        continue
                    inner = roi[iy : hh - iy, ix : w - ix]
                    border_mask = np.ones_like(roi, dtype=bool)
                    border_mask[iy : hh - iy, ix : w - ix] = False
                    border_px = int(np.count_nonzero(border_mask))
                    if border_px <= 0 or inner.size <= 0:
                        continue
                    border_edges = int(np.count_nonzero(roi[border_mask]))
                    inner_edges = int(np.count_nonzero(inner))
                    border_ratio = border_edges / border_px
                    interior_ratio = inner_edges / inner.size
                except Exception:
                    continue
                if border_ratio < IMAGE_COLOR_MIN_BORDER_EDGE_RATIO:
                    continue
                hollow = has_child or (
                    interior_ratio < IMAGE_COLOR_MAX_INTERIOR_TO_BORDER_RATIO * border_ratio
                )
                if not hollow:
                    continue

                aspect_score = max(0.0, min(1.0, 1.0 - abs(aspect - 1.0) / 0.30))
                rect_score = (rectangularity - min_rect) / (1.0 - min_rect) if rectangularity >= min_rect else 0.0
                rect_score = max(0.0, min(1.0, rect_score))
                hollow_score = 1.0 if has_child else 0.75
                continuity = max(0.0, min(1.0, border_ratio / 0.25))
                quad_bonus = 0.05 if n_vertices == 4 else 0.0
                confidence = 0.30 * aspect_score + 0.25 * rect_score + 0.25 * hollow_score + 0.20 * continuity + quad_bonus
                confidence = max(0.0, min(1.0, confidence))
                if confidence < float(cfg.checkbox_min_confidence):
                    continue

                x_pt = x / scale
                y_top_pt = y / scale
                x_canonical = x_pt
                y_canonical = page_h_pt - (y_top_pt + h_pt)
                if not all(math.isfinite(v) for v in (x_canonical, y_canonical, w_pt, h_pt)):
                    continue
                if w_pt <= 0 or h_pt <= 0:
                    continue
                x_canonical = max(0.0, x_canonical)
                y_canonical = max(0.0, y_canonical)
                if x_canonical + w_pt > page_w_pt:
                    w_pt = page_w_pt - x_canonical
                if y_canonical + h_pt > page_h_pt:
                    h_pt = page_h_pt - y_canonical
                if w_pt <= 0 or h_pt <= 0:
                    continue
                try:
                    rect = PdfRect(
                        x=round(x_canonical, 2),
                        y=round(y_canonical, 2),
                        width=round(w_pt, 2),
                        height=round(h_pt, 2),
                    )
                except Exception:
                    continue
                out.append(
                    PdfFieldCandidate(
                        pageIndex=page_idx,
                        rect=rect,
                        candidateType="CHECKBOX",
                        sources=["CHECKBOX"],
                        confidence=float(round(confidence, 3)),
                        metadata={
                            "detector": "checkbox-color-edge",
                            "vector": False,
                            "aspect_ratio": round(float(aspect), 3),
                            "border_edge_ratio": round(float(border_ratio), 3),
                            "interior_edge_ratio": round(float(interior_ratio), 3),
                            "rectangularity": round(float(rectangularity), 3),
                            "approx_vertices": int(n_vertices),
                            "has_child": bool(has_child),
                            "linearity": round(float(linearity), 3),
                            "extent": round(float(extent), 3),
                            "box_snap": round(float(box_snap), 3),
                            "weakest_side": round(float(weakest_side), 3),
                        },
                    )
                )

        # Per-page IoU dedup (mirror of the gray raster path).
        if len(out) > 1:
            ordered = sorted(out, key=lambda c: (-c.confidence, c.rect.x, c.rect.y))
            kept: list[Any] = []
            for cand in ordered:
                ra = (cand.rect.x, cand.rect.y, cand.rect.width, cand.rect.height)
                drop = False
                for ex in kept:
                    rb = (ex.rect.x, ex.rect.y, ex.rect.width, ex.rect.height)
                    ix1 = max(ra[0], rb[0])
                    iy1 = max(ra[1], rb[1])
                    ix2 = min(ra[0] + ra[2], rb[0] + rb[2])
                    iy2 = min(ra[1] + ra[3], rb[1] + rb[3])
                    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                    union = ra[2] * ra[3] + rb[2] * rb[3] - inter
                    iou = inter / union if union > 0 else 0.0
                    if iou > 0.25:
                        drop = True
                        break
                if not drop:
                    kept.append(cand)
            out = sorted(kept, key=lambda c: (c.rect.x, c.rect.y))
        return out
    except Exception as e:
        logger.debug("color-edge checkbox path failed: %s", e)
        return []


def _is_text_contained_in_checkbox(text_rect: dict[str, float], cb_rect: dict[str, float]) -> bool:
    """IMAGE-only conflict rule: a TEXT line fully inside a CHECKBOX square loses."""
    try:
        tol = IMAGE_CONTAIN_TOL_PT
        tx, ty, tw, th = (float(text_rect.get(k, 0.0)) for k in ("x", "y", "width", "height"))
        cx, cy, cw, ch = (float(cb_rect.get(k, 0.0)) for k in ("x", "y", "width", "height"))
        if tw > cw + tol or th > ch + tol:
            return False
        if tx < cx - tol or ty < cy - tol:
            return False
        if (tx + tw) > (cx + cw + tol) or (ty + th) > (cy + ch + tol):
            return False
        return True
    except Exception:
        return False
