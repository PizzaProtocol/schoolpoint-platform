"""Shape-preserving scan-page preprocessing.

Only photometric, never geometric: CLAHE illumination/contrast
normalization is applied when the page needs it. No resize, no deskew, no
perspective — the enhanced array keeps the exact rendered shape, so pixel
coordinates map to canonical PDF points with the plain ``dpi/72`` render
scale (no inverse mapping, no transform bookkeeping).

Reuses the existing, corpus-validated helpers from
``app.services.image_preprocessing`` (``_needs_illumination_normalization``
and ``_apply_clahe``) — no duplicated constants or logic.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.services.image_preprocessing import _apply_clahe, _needs_illumination_normalization


@dataclass(frozen=True)
class ScanPreprocessResult:
    """Result of one scan page preprocessing step."""

    enhanced: np.ndarray
    illumination_applied: bool
    steps: tuple[str, ...] = ()


def prepare_scan_page(gray: np.ndarray) -> ScanPreprocessResult:
    """Enhance a rendered scan page for raster detectors (shape-preserving).

    Args:
        gray: Rendered page grayscale (uint8, shape (h, w)).

    Returns:
        ``ScanPreprocessResult`` with the same shape as ``gray``. Clean and
        well-lit pages pass through unchanged (identity) so the existing
        detector thresholds are not destabilized.
    """
    steps: list[str] = []
    enhanced = gray
    try:
        if _needs_illumination_normalization(gray):
            enhanced = _apply_clahe(gray)
            steps.append("CLAHE")
    except Exception:
        # Never fail the scan pipeline over preprocessing; fall back to the
        # original render.
        return ScanPreprocessResult(enhanced=gray, illumination_applied=False, steps=())
    return ScanPreprocessResult(
        enhanced=enhanced,
        illumination_applied="CLAHE" in steps,
        steps=tuple(steps),
    )