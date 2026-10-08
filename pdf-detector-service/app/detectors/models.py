"""Domain models for blank field detection."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class BBox:
    """Bounding box in PyMuPDF rawdict coordinates.

    Coordinate system contract:
        - Origin: top-left corner of the page.
        - x increases rightward.
        - y increases downward.
        - Units: PDF points (1 pt = 1/72 inch).

    This matches the output of ``page.get_text("rawdict")`` character bboxes.
    The API adapter (``BlankFieldAdapter``) is responsible for converting
    these coordinates to PDF standard (origin bottom-left, y upward) before
    returning results to the frontend.
    """

    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class DetectedBlank:
    """A detected blank field in a PDF page.

    Attributes:
        page: Zero-based page index.
        type: Blank type (e.g., "DOTTED_BLANK", "LINE_BLANK").
        source: Detection source (e.g., "DOTTED", "OPENCV", "UNDERSCORE").
        bbox: Bounding box in PyMuPDF rawdict coordinates.
        text: Optional text content (for text-layer detectors).
        length: Optional length metric (e.g., dot count for dotted blanks).
        left_context: Text context to the left of the blank.
        right_context: Text context to the right of the blank.
        profile: Optional profile classification for dotted blanks.
                 "DOTTED_STANDALONE" for wide standalone blanks.
                 "DOTTED_INLINE" for narrower inline blanks.
                 None for non-dotted blank types.
    """

    page: int
    type: str
    source: str
    bbox: BBox
    text: str | None = None
    length: int | None = None
    left_context: str = ""
    right_context: str = ""
    profile: str | None = None
