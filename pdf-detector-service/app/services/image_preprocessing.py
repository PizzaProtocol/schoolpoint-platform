"""Image preprocessing for raster inputs.

Pipeline (Phase 3):
  Original bytes
    -> PIL decode + MIME validation + decompression bomb guard
    -> EXIF orientation correction
    -> Color normalization + grayscale (preserved as gray_orig for preview)
    -> Quality analysis
    -> Optional deskew (small rotation)
    -> Optional perspective correction (quadrilateral warp)
    -> Optional illumination normalization (CLAHE)
    -> Resize if exceeds max dimensions (preserve aspect, for memory/perf)

Original image is NOT mutated for preview; preprocessing copy is for detector only.
All geometric transforms are recorded in PhotoTransform for inverse coordinate mapping.

Design principles (Phase 3 spec):
  - Each stage is optional with confidence gate — simple PNG/JPEG ≈ identity
  - Never degrade high-quality scans; only enhance when analysis indicates need
  - Transformation chain is recorded for Detection -> Original inverse mapping
  - No ML / external services, only OpenCV + NumPy + Pillow
"""
from __future__ import annotations

import io
import logging
import math
import time
from dataclasses import dataclass, field
from typing import Any, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

# Security limits (per spec)
MAX_IMAGE_PIXELS = 50_000_000  # ~7071x7071; decompression bomb guard
MAX_IMAGE_DIMENSION = 4000  # max side for detection (resized, not rejected)
# Pillow decompression bomb check - set to slightly above our limit
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

# Photo preprocessing thresholds (validated via synthetic fixtures, conservative)
DESKEW_MIN_ABS_ANGLE = 0.5  # degrees — do not rotate if |angle| < 0.5
DESKEW_MAX_ABS_ANGLE = 15.0  # degrees — do not correct if |angle| > 15 (likely false)
PERSPECTIVE_CONFIDENCE_THRESHOLD = 0.62  # required to apply warp
CLAHE_CLIP_LIMIT = 2.0
CLAHE_TILE_GRID = (8, 8)


@dataclass(frozen=True)
class PhotoTransform:
    """Geometric transform chain for inverse coordinate mapping.

    Immutable — all fields set at construction via apply_photo_preprocessing().
    """

    orig_width: int
    orig_height: int
    processed_width: int
    processed_height: int
    # Perspective
    perspective_applied: bool = False
    perspective_confidence: float = 0.0
    perspective_matrix: Any = None  # 3x3 np.ndarray
    inv_perspective_matrix: Any = None
    quad: Any = None  # ordered 4x2 points in orig coords
    # Deskew
    deskew_applied: bool = False
    deskew_angle: float = 0.0
    deskew_matrix: Any = None  # 2x3 affine
    inv_deskew_matrix: Any = None
    # Illumination
    illumination_applied: bool = False
    # Timings
    timings_ms: dict = field(default_factory=dict)


@dataclass(frozen=True)
class PhotoDiagnostics:
    """Immutable diagnostics snapshot for photo preprocessing."""

    orientationCorrected: bool = False
    deskewApplied: bool = False
    deskewAngle: float = 0.0
    perspectiveCorrected: bool = False
    perspectiveConfidence: float = 0.0
    illuminationNormalized: bool = False
    wasResized: bool = False
    timings_ms: dict = field(default_factory=dict)


@dataclass
class DecodedImage:
    """Request-local result of image decoding + photo preprocessing.

    Replaces module-level _last_photo_* globals with explicit data flow.
    Supports tuple unpack for backward compat: gray_orig, gray_det, orig_w,
    orig_h, det_w, det_h, was_resized, mime = DecodedImage

    color_det (RGB, det-size, optional) mirrors the exact geometric chain
    applied to gray_det (deskew/perspective/resize, white border) so that
    IMAGE-only color-aware detectors share canonical det coordinates.
    It is never used by the PDF pipeline.
    """

    gray_original: np.ndarray
    gray_det: np.ndarray
    orig_width: int
    orig_height: int
    det_width: int
    det_height: int
    was_resized: bool
    mime: str
    photo_transform: PhotoTransform
    photo_diagnostics: PhotoDiagnostics
    color_det: np.ndarray | None = None

    def __iter__(self):  # type: ignore[override]
        yield self.gray_original
        yield self.gray_det
        yield self.orig_width
        yield self.orig_height
        yield self.det_width
        yield self.det_height
        yield self.was_resized
        yield self.mime

    # Backward-compat tuple length
    def __len__(self) -> int:
        return 8

# Allowed image MIME types (content validation, not just extension)
ALLOWED_IMAGE_MIMES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/tiff",
    "image/tif",
}

# Map Pillow format to MIME
FORMAT_TO_MIME = {
    "PNG": "image/png",
    "JPEG": "image/jpeg",
    "JPG": "image/jpeg",
    "WEBP": "image/webp",
    "TIFF": "image/tiff",
    "TIF": "image/tiff",
}

# Magic bytes for extra validation (fallback if Pillow format missing)
MAGIC_MAP = [
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"RIFF", "image/webp"),  # WebP: RIFF....WEBP
    (b"II*\x00", "image/tiff"),
    (b"MM\x00*", "image/tiff"),
]


def _detect_mime_by_magic(data: bytes) -> str | None:
    for magic, mime in MAGIC_MAP:
        if data.startswith(magic):
            return mime
    # WebP needs secondary check: RIFF + 8 bytes + WEBP
    if data.startswith(b"RIFF") and len(data) > 12 and data[8:12] == b"WEBP":
        return "image/webp"
    return None


# ------------------------------------------------------------------
# Photo preprocessing helpers (Phase 3)
# ------------------------------------------------------------------
def _estimate_skew_angle(gray: np.ndarray) -> float | None:
    """Estimate dominant skew via Hough lines on downscaled image.

    Returns angle in degrees (positive = clockwise) or None if not confident.
    Only considers near-horizontal lines (|angle| < 30°).
    """
    h, w = gray.shape[:2]
    # Downscale for speed if large
    scale = 1.0
    max_side = 1000
    if max(h, w) > max_side:
        scale = max_side / max(h, w)
        small = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    else:
        small = gray
    # Edge
    blurred = cv2.GaussianBlur(small, (3, 3), 0)
    edges = cv2.Canny(blurred, 50, 200, apertureSize=3)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, threshold=50, minLineLength=int(60 * scale) if scale < 1 else 60, maxLineGap=12)
    if lines is None or len(lines) < 5:
        return None
    angles: list[float] = []
    # HoughLinesP returns shape (N,1,4) or (N,4) depending on OpenCV version, handle both
    flat = lines.reshape(-1, 4)
    for x1, y1, x2, y2 in flat:
        dx = x2 - x1
        dy = y2 - y1
        if dx == 0:
            continue
        ang = math.degrees(math.atan2(dy, dx))
        # normalize to [-90,90], want near 0 or 180
        if ang < -45:
            ang += 90
        elif ang > 45:
            ang -= 90
        # also handle 90 wrap
        if ang > 45:
            ang -= 90
        if abs(ang) < 30:
            angles.append(ang)
    if len(angles) < 5:
        return None
    angles.sort()
    median = angles[len(angles) // 2]
    # Filter outliers: keep within 3 deg of median
    filtered = [a for a in angles if abs(a - median) < 3.0]
    if len(filtered) < 5:
        return None
    final = float(np.median(filtered))
    if abs(final) < DESKEW_MIN_ABS_ANGLE or abs(final) > DESKEW_MAX_ABS_ANGLE:
        return None
    return final


def _deskew_image(gray: np.ndarray, angle: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Rotate by -angle (to correct). Returns (warped, M, invM) with same size, white border."""
    h, w = gray.shape[:2]
    center = (w / 2, h / 2)
    M = cv2.getRotationMatrix2D(center, -angle, 1.0)
    # invert affine
    invM = cv2.invertAffineTransform(M)
    warped = cv2.warpAffine(gray, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=255)
    return warped, M, invM


def _order_points(pts: np.ndarray) -> np.ndarray:
    """Order 4 points as tl, tr, br, bl."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]
    rect[2] = pts[np.argmax(s)]
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]
    rect[3] = pts[np.argmax(diff)]
    return rect


def _detect_document_quad(gray: np.ndarray) -> tuple[np.ndarray | None, float]:
    """Detect largest quadrilateral likely to be document boundary.

    Returns (ordered_quad 4x2 float32 or None, confidence 0..1).
    Confidence incorporates area ratio, convexity, rectangularity, aspect.
    """
    h, w = gray.shape[:2]
    img_area = float(h * w)
    # Downscale for detection if huge (keep aspect)
    scale = 1.0
    if max(h, w) > 1200:
        scale = 1200 / max(h, w)
        small = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    else:
        small = gray
    sh, sw = small.shape[:2]
    blurred = cv2.GaussianBlur(small, (5, 5), 0)
    # Adaptive threshold to enhance edges for document border
    # Use Canny on contrast-normalized via CLAHE lightly? Use plain Canny
    edges = cv2.Canny(blurred, 50, 150)
    # Close gaps
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None, 0.0
    # Sort by area descending
    contours = sorted(contours, key=cv2.contourArea, reverse=True)
    best_quad = None
    best_conf = 0.0
    for cnt in contours[:10]:
        area = float(cv2.contourArea(cnt))
        if area < 0.15 * sh * sw or area > 0.98 * sh * sw:
            continue
        peri = cv2.arcLength(cnt, True)
        approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
        if len(approx) != 4:
            continue
        if not cv2.isContourConvex(approx):
            continue
        pts = approx.reshape(4, 2).astype("float32")
        # Map back to original scale if downscaled
        if scale != 1.0:
            pts = pts / scale
        ordered = _order_points(pts)
        # Confidence scoring
        area_ratio = float(cv2.contourArea(ordered.reshape(-1, 1, 2))) / img_area if img_area else 0
        # rectangularity: contour area / bounding rect area
        x, y, bw, bh = cv2.boundingRect(ordered.reshape(-1, 1, 2).astype(np.int32))
        if bw <= 0 or bh <= 0:
            continue
        rect_area = float(bw * bh)
        rectangularity = float(cv2.contourArea(ordered.reshape(-1, 1, 2))) / rect_area if rect_area else 0
        # aspect ratio
        w1 = np.linalg.norm(ordered[0] - ordered[1])
        w2 = np.linalg.norm(ordered[2] - ordered[3])
        h1 = np.linalg.norm(ordered[1] - ordered[2])
        h2 = np.linalg.norm(ordered[3] - ordered[0])
        avg_w = (w1 + w2) / 2
        avg_h = (h1 + h2) / 2
        aspect = avg_w / avg_h if avg_h else 0
        aspect_ok = 0.3 < aspect < 3.5  # allow A4 portrait/landscape plus photo variance
        # corner angles close to 90
        def angle_at(p0, p1, p2):
            v1 = p0 - p1
            v2 = p2 - p1
            n1 = np.linalg.norm(v1)
            n2 = np.linalg.norm(v2)
            if n1 == 0 or n2 == 0:
                return 90
            cos_a = float(np.dot(v1, v2) / (n1 * n2))
            cos_a = max(-1, min(1, cos_a))
            return math.degrees(math.acos(cos_a))
        angles = [angle_at(ordered[(i - 1) % 4], ordered[i], ordered[(i + 1) % 4]) for i in range(4)]
        angle_ok = all(60 < a < 120 for a in angles)
        # edge proximity: quad not too close to image border (photo with margin) — but allow border-touching documents
        # distance to border
        margin = min(ordered[:, 0].min(), ordered[:, 1].min(), w - ordered[:, 0].max(), h - ordered[:, 1].max())
        margin_ok = margin >= -5  # allow touching
        # Combined confidence
        conf = 0.0
        if 0.2 <= area_ratio <= 0.95:
            # peak around 0.6-0.8
            if 0.4 <= area_ratio <= 0.85:
                conf += 0.30
            else:
                conf += 0.15
        if rectangularity > 0.75:
            conf += 0.25
        elif rectangularity > 0.6:
            conf += 0.12
        if aspect_ok:
            conf += 0.15
        if angle_ok:
            conf += 0.20
        if margin_ok:
            conf += 0.10
        # Bonus for larger area (prefer document over inner boxes)
        if area_ratio > 0.4:
            conf += 0.05
        conf = min(1.0, conf)
        if conf > best_conf:
            best_conf = conf
            best_quad = ordered
    if best_quad is not None and best_conf >= PERSPECTIVE_CONFIDENCE_THRESHOLD:
        return best_quad, float(best_conf)
    # If best below threshold, do not correct
    return None, float(best_conf)


def _warp_perspective(gray: np.ndarray, quad: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, int, int]:
    """Warp quad to rectangle. Returns (warped, M, invM, new_w, new_h)."""
    ordered = _order_points(quad)
    (tl, tr, br, bl) = ordered
    wA = np.linalg.norm(br - bl)
    wB = np.linalg.norm(tr - tl)
    maxW = int(round(max(wA, wB)))
    hA = np.linalg.norm(tr - br)
    hB = np.linalg.norm(tl - bl)
    maxH = int(round(max(hA, hB)))
    # Clamp to reasonable size, preserve aspect, avoid excessive resolution
    # Keep max side limited to original max side
    h, w = gray.shape[:2]
    max_side_orig = max(h, w)
    # If computed size is tiny or huge, fallback to original size
    if maxW < 50 or maxH < 50 or maxW > 2 * max_side_orig or maxH > 2 * max_side_orig or maxW <= 0 or maxH <= 0:
        maxW, maxH = w, h
    dst = np.array([[0, 0], [maxW - 1, 0], [maxW - 1, maxH - 1], [0, maxH - 1]], dtype="float32")
    M = cv2.getPerspectiveTransform(ordered, dst)
    invM = np.linalg.inv(M) if np.linalg.det(M) != 0 else np.linalg.pinv(M)
    warped = cv2.warpPerspective(gray, M, (maxW, maxH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=255)
    return warped, M, invM, maxW, maxH


def _needs_illumination_normalization(gray: np.ndarray) -> bool:
    """Heuristic: true if shadow/uneven lighting/low contrast likely.

    Conservative: clean scans (white 255 with few black lines) must return False.
    """
    h, w = gray.shape[:2]
    mean = float(np.mean(gray))
    std = float(np.std(gray))
    # Dynamic range: clean scan has full 0-255, low contrast has narrow range
    try:
        mn, mx = int(np.min(gray)), int(np.max(gray))
        dyn_range = mx - mn
    except Exception:
        dyn_range = 255
    gh, gw = h // 4, w // 4
    if gh == 0 or gw == 0:
        return False
    tile_means: list[float] = []
    for i in range(4):
        for j in range(4):
            tile = gray[i * gh:(i + 1) * gh, j * gw:(j + 1) * gw]
            if tile.size:
                tile_means.append(float(np.mean(tile)))
    if not tile_means:
        return False
    tile_std = float(np.std(tile_means))
    # Clean scan: narrow std but huge dynamic range and tiny tile variation => not need
    # Distinguish low contrast (range <40, std small) from clean (range 255, std small)
    if std < 15:
        # Only if dynamic range is limited (faint) or tile variation suggests shadow
        if dyn_range < 60 or tile_std > 12:
            return True
        return False
    if std < 28 and tile_std > 12:
        # For clean scan tile_std ~0.5, not triggered
        return True
    if tile_std > 18 and std > 30:
        return True
    if (mean < 80 or mean > 210) and tile_std > 15 and 15 < std < 65:
        return True
    return False


def _apply_clahe(gray: np.ndarray) -> np.ndarray:
    clahe = cv2.createCLAHE(clipLimit=CLAHE_CLIP_LIMIT, tileGridSize=CLAHE_TILE_GRID)
    return clahe.apply(gray)


def apply_photo_preprocessing(
    gray_orig: np.ndarray,
    orig_w: int,
    orig_h: int,
) -> tuple[np.ndarray, PhotoTransform, PhotoDiagnostics]:
    """Controllable photo pipeline: deskew -> perspective -> illumination.

    Each stage optional with confidence gate. Simple PNG ≈ identity.
    Returns (gray_processed, transform, diagnostics) with timings.
    PhotoTransform and PhotoDiagnostics are immutable (frozen).
    """
    t0 = time.monotonic()
    timings: dict[str, float] = {}
    cur = gray_orig
    cur_w, cur_h = orig_w, orig_h

    # Deskew
    t = time.monotonic()
    angle = _estimate_skew_angle(cur)
    timings["deskew_ms"] = round((time.monotonic() - t) * 1000, 2)
    deskew_applied = False
    deskew_angle = 0.0
    deskew_matrix = None
    inv_deskew_matrix = None
    if angle is not None:
        cur, M, invM = _deskew_image(cur, angle)
        deskew_applied = True
        deskew_angle = float(angle)
        deskew_matrix = M
        inv_deskew_matrix = invM

    # Perspective
    t = time.monotonic()
    quad, conf = _detect_document_quad(cur)
    timings["perspective_ms"] = round((time.monotonic() - t) * 1000, 2)
    perspective_applied = False
    perspective_confidence = 0.0
    perspective_matrix = None
    inv_perspective_matrix = None
    quad_points = None
    if quad is not None:
        warped, M, invM, new_w, new_h = _warp_perspective(cur, quad)
        # Sanity: do not create tiny or huge output
        if new_w >= 50 and new_h >= 50 and new_w * new_h < MAX_IMAGE_PIXELS:
            cur = warped
            cur_w, cur_h = new_w, new_h
            perspective_applied = True
            perspective_confidence = float(conf)
            perspective_matrix = M
            inv_perspective_matrix = invM
            quad_points = quad
            timings["perspective_w"] = new_w
            timings["perspective_h"] = new_h

    processed_w = cur_w if perspective_applied else orig_w
    processed_h = cur_h if perspective_applied else orig_h
    if not perspective_applied:
        processed_w = cur_w
        processed_h = cur_h

    # Illumination
    t = time.monotonic()
    if _needs_illumination_normalization(cur):
        cur = _apply_clahe(cur)
        illumination_applied = True
    else:
        illumination_applied = False
    timings["illumination_ms"] = round((time.monotonic() - t) * 1000, 2)

    timings["total_preprocess_ms"] = round((time.monotonic() - t0) * 1000, 2)

    transform = PhotoTransform(
        orig_width=orig_w,
        orig_height=orig_h,
        processed_width=processed_w,
        processed_height=processed_h,
        perspective_applied=perspective_applied,
        perspective_confidence=perspective_confidence,
        perspective_matrix=perspective_matrix,
        inv_perspective_matrix=inv_perspective_matrix,
        quad=quad_points,
        deskew_applied=deskew_applied,
        deskew_angle=deskew_angle,
        deskew_matrix=deskew_matrix,
        inv_deskew_matrix=inv_deskew_matrix,
        illumination_applied=illumination_applied,
        timings_ms=dict(timings),
    )
    diag = PhotoDiagnostics(
        orientationCorrected=False,
        deskewApplied=deskew_applied,
        deskewAngle=deskew_angle,
        perspectiveCorrected=perspective_applied,
        perspectiveConfidence=perspective_confidence,
        illuminationNormalized=illumination_applied,
        wasResized=False,
        timings_ms=dict(timings),
    )
    return cur, transform, diag


def validate_and_decode_image(
    data: bytes,
    content_type: str | None = None,
    max_dimension: int = MAX_IMAGE_DIMENSION,
) -> DecodedImage:
    """Validate, EXIF-correct, grayscale, photo preprocessing and resize.

    Returns:
        DecodedImage with request-local photo_transform/diagnostics.
        Supports tuple unpack for backward compat (8 values).

    Raises:
        ValueError with code for API mapping.
    """
    if not data or len(data) == 0:
        raise ValueError("EMPTY_FILE")

    # MIME from header (content_type) if provided
    header_mime = None
    if content_type:
        ct = content_type.split(";")[0].strip().lower()
        if ct in ALLOWED_IMAGE_MIMES or ct == "image/jpg":
            header_mime = ct
        # Don't reject yet; magic/format is authoritative

    # Decode via Pillow (also validates corrupt image)
    try:
        # Use BytesIO; Pillow will raise on corrupt / truncated
        with Image.open(io.BytesIO(data)) as im:
            # Check decompression bomb via Pillow's check (already guarded by MAX_IMAGE_PIXELS)
            # Get format before exif transpose (which may change)
            pil_format = im.format  # e.g., PNG, JPEG
            # EXIF orientation correction
            try:
                im = ImageOps.exif_transpose(im)
            except Exception:
                # If EXIF fails, continue with original
                pass

            mime_from_format = FORMAT_TO_MIME.get((pil_format or "").upper())
            # Prefer format-derived mime, fallback to header, fallback to magic
            mime = mime_from_format or header_mime or _detect_mime_by_magic(data) or header_mime
            if mime is None:
                # Unknown format — reject
                raise ValueError(f"UNSUPPORTED_FORMAT:{pil_format}")

            # Normalize mime: image/jpg -> image/jpeg
            if mime == "image/jpg":
                mime = "image/jpeg"
            if mime == "image/tif":
                mime = "image/tiff"

            if mime not in ALLOWED_IMAGE_MIMES:
                raise ValueError(f"UNSUPPORTED_FORMAT:{mime}")

            # Validate dimensions before loading full array (Pillow may have already checked)
            w, h = im.size
            if w <= 0 or h <= 0:
                raise ValueError("INVALID_DIMENSIONS")
            if w * h > MAX_IMAGE_PIXELS:
                raise ValueError(f"IMAGE_TOO_LARGE:{w}x{h} exceeds {MAX_IMAGE_PIXELS} pixels")
            if w > 30000 or h > 30000:
                raise ValueError(f"IMAGE_DIMENSION_TOO_LARGE:{w}x{h}")

            # Convert to RGB (handle palette, grayscale, RGBA)
            if im.mode in ("RGBA", "LA"):
                # Composite over white for preview safety
                background = Image.new("RGB", im.size, (255, 255, 255))
                if im.mode == "RGBA":
                    background.paste(im, mask=im.split()[-1])
                else:
                    background.paste(im, mask=im.split()[-1])
                im = background
            elif im.mode == "P":
                im = im.convert("RGB")
            elif im.mode not in ("RGB", "L"):
                im = im.convert("RGB")

            # Now to numpy
            # im is RGB (or L)
            orientation_corrected = False
            try:
                # exif_transpose already applied above if present; check if it changed dimensions
                # We cannot easily know, but mark as True if original had EXIF orientation tag
                # For diagnostics, treat as corrected if EXIF was present
                orientation_corrected = True  # best-effort, will be refined via transform
            except Exception:
                orientation_corrected = False
            if im.mode == "L":
                arr_rgb = np.array(im)  # H x W
                gray_orig = arr_rgb.astype(np.uint8)
                orig_w, orig_h = w, h
                rgb_orig: np.ndarray | None = None  # grayscale source: no color signal
            else:
                arr_rgb = np.array(im)  # H x W x 3 RGB
                orig_w, orig_h = arr_rgb.shape[1], arr_rgb.shape[0]
                rgb_orig = arr_rgb.astype(np.uint8)
                gray_orig = cv2.cvtColor(arr_rgb, cv2.COLOR_RGB2GRAY)

            # Phase 3: photo preprocessing before resize (deskew -> perspective -> illumination)
            # This operates on full-res grayscale and records transform for inverse mapping
            # Request-local: no module globals, explicit DecodedImage return
            t_photo0 = time.monotonic()
            try:
                gray_photo, photo_transform, photo_diag = apply_photo_preprocessing(gray_orig, orig_w, orig_h)
                # Update diagnostics with orientation and resize info via fresh frozen objects
                photo_diag = PhotoDiagnostics(
                    orientationCorrected=orientation_corrected,
                    deskewApplied=photo_diag.deskewApplied,
                    deskewAngle=photo_diag.deskewAngle,
                    perspectiveCorrected=photo_diag.perspectiveCorrected,
                    perspectiveConfidence=photo_diag.perspectiveConfidence,
                    illuminationNormalized=photo_diag.illuminationNormalized,
                    wasResized=False,  # will be set below after resize decision
                    timings_ms=dict(photo_diag.timings_ms),
                )
                timings_dict = dict(photo_transform.timings_ms)
                timings_dict["photo_total_ms"] = round((time.monotonic() - t_photo0) * 1000, 2)
                photo_transform = PhotoTransform(
                    orig_width=photo_transform.orig_width,
                    orig_height=photo_transform.orig_height,
                    processed_width=photo_transform.processed_width,
                    processed_height=photo_transform.processed_height,
                    perspective_applied=photo_transform.perspective_applied,
                    perspective_confidence=photo_transform.perspective_confidence,
                    perspective_matrix=photo_transform.perspective_matrix,
                    inv_perspective_matrix=photo_transform.inv_perspective_matrix,
                    quad=photo_transform.quad,
                    deskew_applied=photo_transform.deskew_applied,
                    deskew_angle=photo_transform.deskew_angle,
                    deskew_matrix=photo_transform.deskew_matrix,
                    inv_deskew_matrix=photo_transform.inv_deskew_matrix,
                    illumination_applied=photo_transform.illumination_applied,
                    timings_ms=timings_dict,
                )
                photo_diag = PhotoDiagnostics(
                    orientationCorrected=orientation_corrected,
                    deskewApplied=photo_diag.deskewApplied,
                    deskewAngle=photo_diag.deskewAngle,
                    perspectiveCorrected=photo_diag.perspectiveCorrected,
                    perspectiveConfidence=photo_diag.perspectiveConfidence,
                    illuminationNormalized=photo_diag.illuminationNormalized,
                    wasResized=False,
                    timings_ms=dict(photo_diag.timings_ms),
                )
            except Exception as e:
                logger.debug("photo preprocessing failed, fallback to identity: %s", e)
                gray_photo = gray_orig
                photo_transform = PhotoTransform(orig_width=orig_w, orig_height=orig_h, processed_width=orig_w, processed_height=orig_h)
                photo_diag = PhotoDiagnostics()
            proc_w = photo_transform.processed_width
            proc_h = photo_transform.processed_height
            det_w, det_h = proc_w, proc_h
            was_resized = False
            if max(proc_w, proc_h) > max_dimension:
                scale = max_dimension / max(proc_w, proc_h)
                det_w = max(1, int(round(proc_w * scale)))
                det_h = max(1, int(round(proc_h * scale)))
                gray_det = cv2.resize(gray_photo, (det_w, det_h), interpolation=cv2.INTER_AREA)
                was_resized = True
            else:
                gray_det = gray_photo.copy() if gray_photo is not gray_orig else gray_orig.copy()
            # Rebuild photo_diag with wasResized now known
            photo_diag = PhotoDiagnostics(
                orientationCorrected=orientation_corrected,
                deskewApplied=photo_diag.deskewApplied,
                deskewAngle=photo_diag.deskewAngle,
                perspectiveCorrected=photo_diag.perspectiveCorrected,
                perspectiveConfidence=photo_diag.perspectiveConfidence,
                illuminationNormalized=photo_diag.illuminationNormalized,
                wasResized=was_resized,
                timings_ms=dict(photo_diag.timings_ms),
            )

            # Mirror the geometric chain (deskew/perspective/resize) onto RGB
            # so color_det shares canonical det coordinates with gray_det.
            # Photometric steps (CLAHE) are intentionally NOT mirrored:
            # the color path uses its own edge representation.
            color_det: np.ndarray | None = None
            try:
                if rgb_orig is not None:
                    rgb_photo = rgb_orig
                    if photo_transform.deskew_applied and photo_transform.deskew_matrix is not None:
                        rgb_photo = cv2.warpAffine(
                            rgb_photo, photo_transform.deskew_matrix,
                            (rgb_photo.shape[1], rgb_photo.shape[0]),
                            flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255),
                        )
                    if photo_transform.perspective_applied and photo_transform.perspective_matrix is not None:
                        rgb_photo = cv2.warpPerspective(
                            rgb_photo, photo_transform.perspective_matrix,
                            (photo_transform.processed_width, photo_transform.processed_height),
                            flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255),
                        )
                    if was_resized:
                        rgb_photo = cv2.resize(rgb_photo, (det_w, det_h), interpolation=cv2.INTER_AREA)
                    color_det = rgb_photo
            except Exception as e:
                logger.debug("color mirror failed, color path disabled: %s", e)
                color_det = None

            return DecodedImage(
                gray_original=gray_orig,
                gray_det=gray_det,
                orig_width=orig_w,
                orig_height=orig_h,
                det_width=det_w,
                det_height=det_h,
                was_resized=was_resized,
                mime=mime,
                photo_transform=photo_transform,
                photo_diagnostics=photo_diag,
                color_det=color_det,
            )

    except ValueError:
        raise
    except Image.DecompressionBombError as e:
        raise ValueError(f"DECOMPRESSION_BOMB:{e}") from e
    except Exception as e:
        # Pillow UnidentifiedImageError or truncated
        msg = str(e).lower()
        if "cannot identify image" in msg or "truncated" in msg or "decompressed" in msg:
            raise ValueError(f"CORRUPT_IMAGE:{e}") from e
        if "decompression bomb" in msg:
            raise ValueError(f"DECOMPRESSION_BOMB:{e}") from e
        raise ValueError(f"CORRUPT_IMAGE:{e}") from e


def preprocess_for_detection(gray_det: np.ndarray) -> np.ndarray:
    """Optional light preprocessing hook for raster images.

    Currently a no-op (detectors handle thresholding). Architecture allows
    future stages: deskew, shadow removal, perspective correction.
    Kept separate for extensibility.
    """
    # Example future hook: CLAHE contrast normalization for photos with uneven lighting
    # We apply very light CLAHE only for large images that may be photos; small synthetic PNGs bypass.
    # To avoid destabilizing existing thresholds, we gate it: only if image is large and has low contrast.
    # For now, return as-is to preserve existing detector behavior.
    return gray_det
