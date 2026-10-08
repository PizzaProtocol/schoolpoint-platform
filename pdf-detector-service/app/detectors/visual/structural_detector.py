"""Structural region detection for dotted blank classification.

Detects horizontal structural elements (table lines, separators, borders)
that should be excluded from blank detection. These are NOT fill-in blanks
but structural content.

This module is used by the classification layer to provide context
for profile assignment.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np


@dataclass(frozen=True)
class StructuralRegion:
    """A detected structural region (horizontal line, separator, etc.)."""

    y_start_pt: float
    y_end_pt: float
    x_start_pt: float
    x_end_pt: float
    kind: str  # "separator", "table_line", "border"
    density: float  # pixel density in the region


def detect_structural_regions(
    gray: np.ndarray,
    scale: float,
    min_density: float = 0.15,
    min_width_ratio: float = 0.3,
    scan_range_px: int = 5,
) -> list[StructuralRegion]:
    """Detect horizontal structural regions on a page.

    Scans for rows with high pixel density that indicate horizontal lines,
    table borders, or separators. These are NOT fill-in blanks.

    Args:
        gray: Grayscale page image.
        scale: PDF points per pixel.
        min_density: Minimum pixel density to consider a row structural.
        min_width_ratio: Minimum width ratio of page to consider structural.
        scan_range_px: Range around each row to check for continuity.

    Returns:
        List of detected structural regions.
    """
    h, w = gray.shape
    min_width_px = int(w * min_width_ratio)

    # Find rows with high density
    dark_threshold = 200
    structural_rows: list[tuple[int, float]] = []

    for y in range(h):
        row = gray[y, :]
        dark_count = np.sum(row < dark_threshold)
        density = dark_count / w if w > 0 else 0

        if density >= min_density and dark_count >= min_width_px:
            structural_rows.append((y, density))

    if not structural_rows:
        return []

    # Merge consecutive rows into regions
    regions: list[StructuralRegion] = []
    region_start = structural_rows[0][0]
    region_density = structural_rows[0][1]
    region_count = 1

    for i in range(1, len(structural_rows)):
        y, density = structural_rows[i]
        prev_y = structural_rows[i - 1][0]

        if y - prev_y <= scan_range_px:
            # Continue current region
            region_density = (region_density * region_count + density) / (region_count + 1)
            region_count += 1
        else:
            # Finalize current region
            if region_count >= 3:  # Minimum height for structural region
                regions.append(StructuralRegion(
                    y_start_pt=region_start / scale,
                    y_end_pt=(prev_y + 1) / scale,
                    x_start_pt=0.0,
                    x_end_pt=w / scale,
                    kind="separator" if region_count < 10 else "table_line",
                    density=round(region_density, 3),
                ))
            region_start = y
            region_density = density
            region_count = 1

    # Finalize last region
    if region_count >= 3:
        regions.append(StructuralRegion(
            y_start_pt=region_start / scale,
            y_end_pt=(structural_rows[-1][0] + 1) / scale,
            x_start_pt=0.0,
            x_end_pt=w / scale,
            kind="separator" if region_count < 10 else "table_line",
            density=round(region_density, 3),
        ))

    return regions


def detect_text_line_positions(
    gray: np.ndarray,
    scale: float,
    min_density: float = 0.02,
    max_density: float = 0.15,
    min_line_width_pt: float = 30.0,
) -> list[float]:
    """Detect approximate y positions of text lines.

    Used for text proximity analysis in profile classification.
    Text lines are rows with moderate pixel density (not structural,
    not empty).

    Args:
        gray: Grayscale page image.
        scale: PDF points per pixel.
        min_density: Minimum density to consider a row as text.
        max_density: Maximum density before considering structural.
        min_line_width_pt: Minimum width in PDF points for a text line.

    Returns:
        List of y positions (PDF points) of detected text lines.
    """
    h, w = gray.shape
    min_width_px = int(min_line_width_pt * scale)
    dark_threshold = 200

    text_rows: list[int] = []

    for y in range(h):
        row = gray[y, :]
        dark_count = np.sum(row < dark_threshold)
        density = dark_count / w if w > 0 else 0

        if min_density <= density <= max_density and dark_count >= min_width_px:
            text_rows.append(y)

    if not text_rows:
        return []

    # Merge consecutive rows into text lines
    line_positions: list[float] = []
    line_start = text_rows[0]
    line_count = 1

    for i in range(1, len(text_rows)):
        y = text_rows[i]
        prev_y = text_rows[i - 1]

        if y - prev_y <= 3:  # Close rows belong to same text line
            line_count += 1
        else:
            # Text line center
            center_y = (line_start + prev_y) / 2
            if line_count >= 2:  # Minimum height for text line
                line_positions.append(center_y / scale)
            line_start = y
            line_count = 1

    # Finalize last line
    if line_count >= 2:
        center_y = (line_start + text_rows[-1]) / 2
        line_positions.append(center_y / scale)

    return line_positions
