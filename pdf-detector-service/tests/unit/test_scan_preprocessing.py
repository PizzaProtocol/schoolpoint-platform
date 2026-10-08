"""Unit tests for scan-aware raster preprocessing (shape-preserving CLAHE)."""
import numpy as np

from app.detectors.scan.preprocessing import prepare_scan_page


def _page(dtype=np.uint8, shape=(1754, 1240)) -> np.ndarray:
    return np.full(shape, 255, dtype=dtype)


class TestScanPreprocessing:
    def test_returns_enhanced_and_shape(self):
        gray = _page()
        result = prepare_scan_page(gray)
        assert result.enhanced is not None
        assert result.enhanced.shape == gray.shape

    def test_clean_high_contrast_scan_identity(self):
        gray = _page()
        # scattered ink in every tile + full dynamic range = a clean scan
        rng = np.random.default_rng(7)
        mask = rng.random(gray.shape) > 0.995
        gray[mask] = 0
        gray[100:110, 300:700] = 0
        result = prepare_scan_page(gray)
        # clean scan: high dynamic range, no uneven illumination -> pass-through
        assert result.illumination_applied is False
        assert result.enhanced is gray or np.array_equal(result.enhanced, gray)

    def test_shape_preserved_under_uneven_illumination(self):
        gray = _page()
        # strong horizontal gradient pretending illumination falloff
        ramp = np.tile(np.linspace(0, 255, gray.shape[1], dtype=np.uint8), (gray.shape[0], 1))
        gray = np.minimum(gray, ramp)
        result = prepare_scan_page(gray)
        assert result.enhanced.shape == gray.shape
        assert result.enhanced.dtype == gray.dtype

    def test_low_contrast_gray_page_is_enhanced(self):
        gray = np.full((1754, 1240), 200, dtype=np.uint8)
        gray[100:110, 100:500] = 160
        result = prepare_scan_page(gray)
        # low-contrast background (far from white) triggers normalization
        assert result.illumination_applied is True
        assert result.enhanced is not gray

    def test_low_contrast_yellow_stain_page_is_enhanced(self):
        gray = np.full((1754, 1240), 235, dtype=np.uint8)
        # warm/yellow-ish stain: slightly reduced channel values in a patch
        gray[300:700, 300:700] = 205
        result = prepare_scan_page(gray)
        assert result.illumination_applied is True

    def test_exception_safe_fallback(self):
        class Boom:
            shape = (10, 10)
            dtype = np.uint8

            def __getattr__(self, _):
                raise RuntimeError("boom")

        result = prepare_scan_page(Boom())  # type: ignore[arg-type]
        assert result.enhanced is not None
        assert "fallback" in result.steps or result.illumination_applied is False

    def test_unsupported_input_is_graceful(self):
        rgb = np.full((10, 10, 3), 255, dtype=np.uint8)
        result = prepare_scan_page(rgb)
        assert result.enhanced is not None
        assert result.enhanced.shape[:2] == rgb.shape[:2]