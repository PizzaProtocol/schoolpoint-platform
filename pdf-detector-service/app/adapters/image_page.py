"""ImagePage abstraction — common image-based detection layer.

Unified representation for both PDF-rendered pages and raw raster images.
All detectors operate on ImagePage; PDF-specific vector/text paths remain
separate and graceful (return [] for images).

Coordinates: detection is performed on the possibly resized grayscale image
(det_w x det_h). Final coordinates are mapped back to the original image
space (orig_w x orig_h) with top-left origin for API output, per spec
0 <= x < orig_w, 0 <= y < orig_h.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

import numpy as np

SourceType = Literal["PDF", "IMAGE"]


@dataclass(frozen=True)
class ImagePage:
    """Single page represented as an image for the common detector engine."""

    # Grayscale detection image (uint8). Shape (det_h, det_w)
    image: np.ndarray
    # Original image dimensions (before any resize) — API output coords reference this
    orig_width: int
    orig_height: int
    # Detection image dimensions (may be resized for performance)
    det_width: int
    det_height: int
    # Zero-based page index (0 for single-image documents)
    page_index: int
    # Source type
    source_type: SourceType
    # Whether the image was resized for detection (needs coordinate scaling)
    was_resized: bool
    # Scale factors to map detection pixels -> original pixels
    scale_x: float
    scale_y: float
    # DPI-like scale used for detector pt thresholds (cfg.scale = dpi/72)
    # Kept for geometry compatibility with existing detectors
    detector_scale: float
    # Page dimensions in PDF points as seen by detectors (det/ scale)
    page_width_pt: float
    page_height_pt: float
    # Optional metadata (format, exif corrected, etc.)
    metadata: dict
    # Photo preprocessing chain (Phase 3) — for inverse coordinate mapping
    # If no geometric transform, these remain identity (processed == orig)
    processed_width: int = 0
    processed_height: int = 0
    perspective_matrix: Any = None  # 3x3
    inv_perspective_matrix: Any = None
    deskew_angle: float = 0.0
    deskew_matrix: Any = None  # 2x3
    inv_deskew_matrix: Any = None
    photo_timings: dict = field(default_factory=dict)
    photo_diagnostics: dict = field(default_factory=dict)
    # Optional RGB detection image (same det_w x det_h as `image`).
    # Set only for IMAGE sources to feed the IMAGE-only color-aware
    # checkbox path. Always None for PDF — the PDF pipeline never uses it.
    # Stored as object (np.ndarray) to keep the dataclass frozen.
    color_det: Any = None
