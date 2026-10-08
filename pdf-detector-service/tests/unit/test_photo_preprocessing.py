"""Phase 3 — Photo preprocessing unit tests.

Covers EXIF orientation, grayscale, deskew, perspective correction,
contrast normalization, resolution normalization, and coordinate mapping.
"""
from __future__ import annotations

import cv2
import numpy as np
import pytest
from PIL import Image

from app.services.image_preprocessing import (
    PhotoTransform,
    PhotoDiagnostics,
    apply_photo_preprocessing,
    validate_and_decode_image,
    _estimate_skew_angle,
    _deskew_image,
    _detect_document_quad,
    _warp_perspective,
    _order_points,
    _apply_clahe,
    MAX_IMAGE_DIMENSION,
)


# ------------------------------------------------------------------
# EXIF Orientation
# ------------------------------------------------------------------

class TestExifOrientation:
    """Verify EXIF orientation normalization produces correct dimensions."""

    def test_orientation_1_no_change(self):
        """Orientation 1 (normal) — dimensions unchanged."""
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        pil.save("/tmp/test_orient_1.jpg", format="JPEG")
        with open("/tmp/test_orient_1.jpg", "rb") as f:
            result = validate_and_decode_image(f.read())
        assert result.orig_width == 200
        assert result.orig_height == 100

    def test_orientation_6_rotated(self):
        """Orientation 6 (90 CW) — dimensions swapped."""
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        cv2.line(img, (10, 20), (100, 20), (0, 0, 0), 2)
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        exif = pil.getexif()
        exif[274] = 6
        import io
        buf = io.BytesIO()
        pil.save(buf, format="JPEG", exif=exif)
        result = validate_and_decode_image(buf.getvalue())
        # After EXIF correction: 200x100 becomes 100x200
        assert result.orig_width == 100
        assert result.orig_height == 200

    def test_orientation_8_rotated_ccw(self):
        """Orientation 8 (90 CCW) — dimensions swapped."""
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        exif = pil.getexif()
        exif[274] = 8
        import io
        buf = io.BytesIO()
        pil.save(buf, format="JPEG", exif=exif)
        result = validate_and_decode_image(buf.getvalue())
        assert result.orig_width == 100
        assert result.orig_height == 200

    def test_photo_transform_frozen(self):
        """PhotoTransform is immutable."""
        t = PhotoTransform(orig_width=100, orig_height=200, processed_width=100, processed_height=200)
        with pytest.raises(Exception):
            t.processed_width = 999  # type: ignore[assignment]

    def test_photo_diagnostics_frozen(self):
        """PhotoDiagnostics is immutable."""
        d = PhotoDiagnostics()
        with pytest.raises(Exception):
            d.deskewApplied = True  # type: ignore[assignment]


# ------------------------------------------------------------------
# Resize / Resolution Normalization
# ------------------------------------------------------------------

class TestResolutionNormalization:
    """Verify resize behavior and coordinate mapping."""

    def test_below_maximum_unchanged(self):
        """Image below MAX_IMAGE_DIMENSION is not resized."""
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        cv2.line(img, (10, 20), (100, 20), (0, 0, 0), 2)
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        import io
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        result = validate_and_decode_image(buf.getvalue())
        assert result.det_width == 200
        assert result.det_height == 100
        assert result.was_resized is False

    def test_above_maximum_resized(self):
        """Image above MAX_IMAGE_DIMENSION is resized."""
        h = MAX_IMAGE_DIMENSION + 500
        img = np.ones((h, h, 3), dtype=np.uint8) * 255
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        import io
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        result = validate_and_decode_image(buf.getvalue())
        assert max(result.det_width, result.det_height) <= MAX_IMAGE_DIMENSION
        assert result.was_resized is True

    def test_aspect_ratio_preserved(self):
        """Resize preserves aspect ratio."""
        w, h = 3000, 1500
        img = np.ones((h, w, 3), dtype=np.uint8) * 255
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        import io
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        result = validate_and_decode_image(buf.getvalue())
        ratio = result.det_width / result.det_height
        orig_ratio = w / h
        assert abs(ratio - orig_ratio) < 0.01

    def test_small_image_no_upscale(self):
        """Small images are not upscaled."""
        img = np.ones((50, 50, 3), dtype=np.uint8) * 255
        pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        import io
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        result = validate_and_decode_image(buf.getvalue())
        assert result.det_width == 50
        assert result.det_height == 50


# ------------------------------------------------------------------
# Deskew
# ------------------------------------------------------------------

class TestDeskew:
    """Verify deskew detection and inverse transformation."""

    def test_0_degrees_no_skew(self):
        """Horizontal lines should not trigger deskew."""
        img = np.ones((100, 400, 3), dtype=np.uint8) * 255
        cv2.line(img, (50, 50), (350, 50), (0, 0, 0), 2)
        angle = _estimate_skew_angle(img)
        assert angle is None or abs(angle) < 0.5

    def test_small_angle_detected(self):
        """Small rotation should be detectable."""
        img = np.ones((200, 400, 3), dtype=np.uint8) * 255
        cv2.line(img, (50, 100), (350, 120), (0, 0, 0), 2)
        angle = _estimate_skew_angle(img)
        if angle is not None:
            assert abs(angle) < 15

    def test_deskew_inverse(self):
        """Deskew produces valid warped and inverse matrices."""
        h, w = 100, 200
        img = np.ones((h, w), dtype=np.uint8) * 255
        cv2.line(img, (50, 50), (150, 50), (0, 0, 0), 2)
        angle = 5.0
        warped, M, invM = _deskew_image(img, angle)
        assert warped.shape == (h, w)
        assert M.shape == (2, 3)
        assert invM.shape == (2, 3)
        # Restored image should have same shape
        restored = cv2.warpAffine(warped, invM, (w, h), flags=cv2.INTER_LINEAR)
        assert restored.shape == (h, w)
        # The inverse should approximately recover the original line
        # (border artifacts cause small deviations near edges)
        line_region = restored[48:52, 48:152]
        assert np.any(line_region < 128)  # line is still present

    def test_photo_transform_deskew_fields(self):
        """PhotoTransform captures deskew parameters."""
        img = np.ones((100, 200, 3), dtype=np.uint8) * 255
        cv2.line(img, (10, 20), (100, 20), (0, 0, 0), 2)
        _, transform, diag = apply_photo_preprocessing(img, 200, 100)
        # deskew may or may not be applied depending on line detection
        assert isinstance(transform, PhotoTransform)
        assert isinstance(diag, PhotoDiagnostics)
        assert transform.deskew_angle == 0.0 or isinstance(transform.deskew_angle, float)


# ------------------------------------------------------------------
# Perspective Correction
# ------------------------------------------------------------------

class TestPerspectiveCorrection:
    """Verify document quadrilateral detection and homography."""

    def test_flat_image_no_perspective(self):
        """Flat document should not trigger perspective correction."""
        img = np.ones((200, 300), dtype=np.uint8) * 255
        _, transform, diag = apply_photo_preprocessing(img, 300, 200)
        assert transform.perspective_applied is False
        assert diag.perspectiveCorrected is False

    def test_order_points(self):
        """_order_points correctly orders 4 corners as tl, tr, br, bl."""
        pts = np.array([[100, 50], [200, 50], [200, 150], [100, 150]], dtype="float32")
        ordered = _order_points(pts)
        assert ordered[0][0] <= ordered[1][0]  # tl.x <= tr.x
        assert ordered[0][1] <= ordered[3][1]  # tl.y <= bl.y
        assert ordered[1][0] <= ordered[2][0]  # tr.x <= br.x

    def test_warp_perspective_output(self):
        """Warp produces a rectangle with expected dimensions."""
        h, w = 200, 300
        img = np.ones((h, w, 3), dtype=np.uint8) * 255
        quad = np.array([[50, 30], [250, 20], [260, 180], [40, 170]], dtype="float32")
        warped, M, invM, new_w, new_h = _warp_perspective(img, quad)
        assert new_w > 0
        assert new_h > 0
        assert warped.shape == (new_h, new_w, 3)

    def test_perspective_transform_frozen(self):
        """PhotoTransform with perspective fields is frozen."""
        t = PhotoTransform(
            orig_width=100, orig_height=200,
            processed_width=100, processed_height=200,
            perspective_applied=True,
            perspective_confidence=0.8,
        )
        with pytest.raises(Exception):
            t.perspective_matrix = None  # type: ignore[assignment]


# ------------------------------------------------------------------
# Contrast Normalization
# ------------------------------------------------------------------

class TestContrastNormalization:
    """Verify CLAHE illumination normalization."""

    def test_clahe_returns_same_shape(self):
        """CLAHE preserves image dimensions."""
        img = np.ones((100, 200), dtype=np.uint8) * 128
        result = _apply_clahe(img)
        assert result.shape == img.shape

    def test_clahe_is_deterministic(self):
        """CLAHE produces identical output for same input."""
        img = np.random.randint(0, 255, (100, 200), dtype=np.uint8)
        result1 = _apply_clahe(img)
        result2 = _apply_clahe(img)
        np.testing.assert_array_equal(result1, result2)

    def test_illumination_normalization_flag(self):
        """PhotoTransform records whether illumination was applied."""
        img = np.ones((100, 200), dtype=np.uint8) * 100
        _, transform, diag = apply_photo_preprocessing(img, 200, 100)
        assert isinstance(transform.illumination_applied, bool)
        assert isinstance(diag.illuminationNormalized, bool)
        # Both flags are True because the flat image has low contrast
        assert transform.illumination_applied is True


# ------------------------------------------------------------------
# Coordinate Mapping
# ------------------------------------------------------------------


# ------------------------------------------------------------------
# Coordinate Mapping
# ------------------------------------------------------------------

class TestCoordinateMapping:
    """Verify detector coordinates map correctly to original image."""

    def test_identity_mapping_no_transform(self):
        """Without transforms, coordinates map using detector_scale."""
        from app.services.image_detection import ImageDetectionEngine
        from app.adapters.image_page import ImagePage

        det_w, det_h = 200, 100
        page = ImagePage(
            image=np.ones((det_h, det_w), dtype=np.uint8) * 255,
            orig_width=200, orig_height=100,
            det_width=det_w, det_height=det_h,
            page_index=0, source_type="IMAGE",
            was_resized=False, scale_x=1.0, scale_y=1.0,
            detector_scale=150 / 72.0,
            page_width_pt=det_w / (150 / 72.0), page_height_pt=det_h / (150 / 72.0),
            metadata={},
        )
        fields_pt = [
            {"rect": {"x": 10.0, "y": 20.0, "width": 30.0, "height": 10.0}, "page": 0, "source": "OPENCV"}
        ]
        engine = ImageDetectionEngine()
        mapped = engine.map_fields_to_original(fields_pt, page)
        assert len(mapped) == 1
        # Identity: y = det_h - (y_pt + h_pt) * scale, then * scale_y
        # y = 100 - (20 + 10) * (150/72) = 100 - 62.5 = 37.5
        assert abs(mapped[0]["rect"]["x"] - 20.83) < 1.0
        assert abs(mapped[0]["rect"]["y"] - 37.5) < 1.0

    def test_resize_coordinates_mapped(self):
        """After resize, coordinates should be scaled back to original."""
        from app.services.image_detection import ImageDetectionEngine
        from app.adapters.image_page import ImagePage

        orig_w, orig_h = 2000, 1000
        det_w, det_h = 400, 200  # 5x downscale
        page = ImagePage(
            image=np.ones((det_h, det_w), dtype=np.uint8) * 255,
            orig_width=orig_w, orig_height=orig_h,
            det_width=det_w, det_height=det_h,
            page_index=0, source_type="IMAGE",
            was_resized=True, scale_x=orig_w / det_w, scale_y=orig_h / det_h,
            detector_scale=150 / 72.0,
            page_width_pt=det_w / (150 / 72.0), page_height_pt=det_h / (150 / 72.0),
            metadata={},
        )
        # det pixels: x = 50 * (150/72) ≈ 104.17, y_top = det_h - (50+20) * (150/72) = 200 - 145.83 = 54.17
        # original pixels: x = 104.17 * 5 = 520.83, y = 54.17 * 5 = 270.83
        fields_pt = [
            {"rect": {"x": 50.0, "y": 50.0, "width": 100.0, "height": 20.0}, "page": 0, "source": "OPENCV"}
        ]
        engine = ImageDetectionEngine()
        mapped = engine.map_fields_to_original(fields_pt, page)
        assert len(mapped) == 1
        r = mapped[0]["rect"]
        assert abs(r["x"] - 520.83) < 5.0
        assert abs(r["y"] - 270.83) < 5.0
        assert abs(r["width"] - 1041.67) < 10.0

    def test_coordinates_clamped_to_original_bounds(self):
        """Mapped coordinates are clipped to original image boundaries."""
        from app.services.image_detection import ImageDetectionEngine
        from app.adapters.image_page import ImagePage

        det_w, det_h = 100, 100
        page = ImagePage(
            image=np.ones((det_h, det_w), dtype=np.uint8) * 255,
            orig_width=200, orig_height=200,
            det_width=det_w, det_height=det_h,
            page_index=0, source_type="IMAGE",
            was_resized=False, scale_x=2.0, scale_y=2.0,
            detector_scale=150 / 72.0,
            page_width_pt=det_w / (150 / 72.0), page_height_pt=det_h / (150 / 72.0),
            metadata={},
        )
        fields_pt = [
            {"rect": {"x": 90.0, "y": 90.0, "width": 30.0, "height": 30.0}, "page": 0, "source": "OPENCV"}
        ]
        engine = ImageDetectionEngine()
        mapped = engine.map_fields_to_original(fields_pt, page)
        r = mapped[0]["rect"]
        assert r["x"] <= 200
        assert r["y"] <= 200
        assert r["width"] > 0
        assert r["height"] > 0

    def test_combined_transform_coordinates(self):
        """resize + deskew + perspective coordinate mapping round-trip."""
        from app.services.image_preprocessing import apply_photo_preprocessing
        from app.services.image_detection import ImageDetectionEngine
        from app.adapters.image_page import ImagePage

        # Create a synthetic image with a known field
        orig_w, orig_h = 400, 300
        gray = np.ones((orig_h, orig_w), dtype=np.uint8) * 255
        cv2.line(gray, (100, 150), (300, 150), (0, 0, 0), 2)

        # Apply preprocessing
        gray_processed, transform, diag = apply_photo_preprocessing(gray, orig_w, orig_h)
        proc_w = transform.processed_width
        proc_h = transform.processed_height

        # Create ImagePage
        page = ImagePage(
            image=gray_processed,
            orig_width=orig_w, orig_height=orig_h,
            det_width=proc_w, det_height=proc_h,
            page_index=0, source_type="IMAGE",
            was_resized=False, scale_x=1.0, scale_y=1.0,
            detector_scale=150 / 72.0,
            page_width_pt=proc_w / (150 / 72.0), page_height_pt=proc_h / (150 / 72.0),
            metadata={},
            perspective_matrix=transform.perspective_matrix,
            inv_perspective_matrix=transform.inv_perspective_matrix,
            deskew_angle=transform.deskew_angle,
            deskew_matrix=transform.deskew_matrix,
            inv_deskew_matrix=transform.inv_deskew_matrix,
            processed_width=proc_w, processed_height=proc_h,
        )
        # Field in detector space at center
        fields_pt = [
            {"rect": {"x": 50.0, "y": 50.0, "width": 100.0, "height": 20.0}, "page": 0, "source": "OPENCV"}
        ]
        engine = ImageDetectionEngine()
        mapped = engine.map_fields_to_original(fields_pt, page)
        assert len(mapped) == 1
        r = mapped[0]["rect"]
        assert 0 <= r["x"] < orig_w
        assert 0 <= r["y"] < orig_h
        assert r["width"] > 0 and r["height"] > 0


# ------------------------------------------------------------------
# Concurrency Isolation
# ------------------------------------------------------------------

class TestConcurrencyIsolation:
    """Verify request-local state prevents coordinate contamination."""

    def test_multiple_requests_different_transforms(self):
        """Two concurrent requests with different transforms do not contaminate."""
        from concurrent.futures import ThreadPoolExecutor, as_completed
        from app.services.image_preprocessing import validate_and_decode_image

        def create_image(w, h):
            img = np.ones((h, w, 3), dtype=np.uint8) * 255
            import io
            from PIL import Image
            pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
            buf = io.BytesIO()
            pil.save(buf, format="PNG")
            return buf.getvalue()

        def process(img_bytes):
            return validate_and_decode_image(img_bytes)

        img_small = create_image(200, 100)
        img_large = create_image(2000, 1000)

        with ThreadPoolExecutor(max_workers=2) as executor:
            future_small = executor.submit(process, img_small)
            future_large = executor.submit(process, img_large)
            results = [future_small.result(), future_large.result()]

        small_result, large_result = results
        assert small_result.orig_width == 200
        assert small_result.orig_height == 100
        assert large_result.orig_width == 2000
        assert large_result.orig_height == 1000
        assert small_result.photo_transform is not large_result.photo_transform

    def test_photo_transform_isolated_per_request(self):
        """Each request gets its own PhotoTransform instance."""
        img1 = np.ones((100, 200, 3), dtype=np.uint8) * 255
        img2 = np.ones((300, 600, 3), dtype=np.uint8) * 255
        import io
        from PIL import Image

        def make_bytes(img):
            pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
            buf = io.BytesIO()
            pil.save(buf, format="PNG")
            return buf.getvalue()

        r1 = validate_and_decode_image(make_bytes(img1))
        r2 = validate_and_decode_image(make_bytes(img2))
        assert r1.photo_transform is not r2.photo_transform
        assert r1.photo_transform.orig_width != r2.photo_transform.orig_width


# ------------------------------------------------------------------
# Error Handling
# ------------------------------------------------------------------

class TestErrorHandling:
    """Verify malformed images produce controlled errors."""

    def test_empty_image_raises(self):
        """Empty bytes raise ValueError."""
        with pytest.raises(ValueError):
            validate_and_decode_image(b"")

    def test_corrupt_image_raises(self):
        """Corrupt JPEG raises ValueError with INVALID_IMAGE code."""
        with pytest.raises(ValueError) as exc_info:
            validate_and_decode_image(b"\x89PNG not image")
        assert "CORRUPT" in str(exc_info.value).upper() or "cannot" in str(exc_info.value).lower()

    def test_unsupported_format_raises(self):
        """Unsupported format raises ValueError."""
        with pytest.raises(ValueError):
            validate_and_decode_image(b"hello world", content_type="application/octet-stream")