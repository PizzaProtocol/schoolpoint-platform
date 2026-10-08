"""Adapter layer: transforms domain models to API DTOs."""
from __future__ import annotations

import hashlib
from typing import Any, Dict

from app.detectors.models import DetectedBlank
from app.text.coords import pdf_top_left_bbox_to_canonical


class BlankFieldAdapter:
    """Converts DetectedBlank domain objects to API-compatible dicts.

    Coordinate conversion:
        ``DetectedBlank.bbox`` uses PyMuPDF rawdict coordinates
        (origin top-left, y increases downward).

        The API DTO ``rect`` uses PDF standard coordinates
        (origin bottom-left, y increases upward), which is what
        pdfjs-dist's ``viewport.convertToViewportPoint`` expects.

        The conversion applied is::

            api_y = page_height - (bbox.y + bbox.height)
            api_height = bbox.height   # unchanged
            api_x = bbox.x             # unchanged
            api_width = bbox.width     # unchanged
    """

    @staticmethod
    def to_api_dto(blank: DetectedBlank, page_height: float) -> Dict[str, Any]:
        """Transform a DetectedBlank into a REST API DTO dict.

        Args:
            blank: The detected blank in PyMuPDF coordinates.
            page_height: Height of the PDF page in points (from ``page.rect.height``).

        Returns:
            A dict compatible with the ``DetectedField`` Pydantic schema,
            with ``rect`` in PDF standard coordinates (origin bottom-left).
        """
        unique_string = f"{blank.source}_{blank.page}_{blank.bbox.x}_{blank.bbox.y}"
        field_id = hashlib.md5(unique_string.encode()).hexdigest()[:10]

        # Convert from PyMuPDF coords (origin top-left) to PDF standard via shared utility
        # Use utility for y only, preserve original x/width/height verbatim to avoid float recompute drift
        try:
            canonical = pdf_top_left_bbox_to_canonical(
                blank.bbox.x,
                blank.bbox.y,
                blank.bbox.x + blank.bbox.width,
                blank.bbox.y + blank.bbox.height,
                page_height,
            )
            api_y = canonical.y
            api_x = blank.bbox.x
            api_w = blank.bbox.width
            api_h = blank.bbox.height
        except Exception:
            # Fallback to manual if utility rejects (e.g., zero size) — preserve old behavior
            api_y = page_height - (blank.bbox.y + blank.bbox.height)
            api_x = blank.bbox.x
            api_w = blank.bbox.width
            api_h = blank.bbox.height

        return {
            "id": f"field_{field_id}",
            "page": blank.page,
            "type": blank.type,
            "source": blank.source,
            "rect": {
                "x": api_x,
                "y": round(api_y, 2),
                "width": api_w,
                "height": api_h,
            },
            "confidence": 1.0,
            "text": blank.text,
            "length": blank.length,
            "left_context": blank.left_context,
            "right_context": blank.right_context,
        }
