"""Unified Text Model — Phase 4.2.

Single immutable representation for PDF native and OCR text.
Coordinate space is explicit on every word/line/page.
No NumPy, no PIL, no fitz objects stored.

Invariants:
- TextWord frozen, deterministic id, source + coordinate_space required
- TextLine invariants: same page/source/coordinate_space, ordered
- TextPage invariants: all children same page/coordinate_space, within bounds
- TextLayer frozen, mixed pages supported via per-page source
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import Enum

from app.schemas.detection import PdfRect


class TextSource(str, Enum):
    PDF_NATIVE = "PDF_NATIVE"
    OCR = "OCR"
    MIXED = "MIXED"


class CoordinateSpace(str, Enum):
    PDF_POINTS_BOTTOM_LEFT = "PDF_POINTS_BOTTOM_LEFT"
    IMAGE_PIXELS_TOP_LEFT = "IMAGE_PIXELS_TOP_LEFT"


# Bounding tolerance for page checks (pt or px)
_BOUNDS_EPS = 1e-6
_BOUNDS_TOL = 0.5  # allow small OCR rounding overshoot


def _is_finite(v: float) -> bool:
    return isinstance(v, (int, float)) and math.isfinite(float(v))


@dataclass(frozen=True)
class TextWord:
    """Immutable word in unified layer.

    bbox is PdfRect but its interpretation depends on coordinate_space.
    - PDF_POINTS_BOTTOM_LEFT: origin bottom-left, units pt
    - IMAGE_PIXELS_TOP_LEFT: origin top-left, units px

    No PhotoTransform, no numpy stored.
    """

    id: str
    text: str
    bbox: PdfRect
    confidence: float | None
    source: TextSource
    coordinate_space: CoordinateSpace
    page_index: int
    language: str | None = None


@dataclass(frozen=True)
class TextLine:
    """Immutable line aggregating words."""

    id: str
    text: str
    bbox: PdfRect
    words: tuple[TextWord, ...]
    page_index: int
    source: TextSource
    coordinate_space: CoordinateSpace


@dataclass(frozen=True)
class TextPage:
    """Immutable page. All words/lines share page_index and coordinate_space."""

    page_index: int
    width: float
    height: float
    coordinate_space: CoordinateSpace
    words: tuple[TextWord, ...]
    lines: tuple[TextLine, ...]
    source: TextSource


@dataclass(frozen=True)
class TextLayer:
    """Immutable document layer. Pages may have different sources (mixed PDF)."""

    pages: tuple[TextPage, ...]
    # Aggregate source: derived from pages if not supplied explicitly
    source: TextSource
    language: str | None = None
    # Non-sensitive diagnostics, no image, no request state
    diagnostics: tuple[tuple[str, object], ...] = field(default_factory=tuple)

    @property
    def aggregate_source(self) -> TextSource:
        if not self.pages:
            return self.source
        uniq = {p.source for p in self.pages}
        if len(uniq) == 1:
            return next(iter(uniq))
        return TextSource.MIXED


# Validation helpers (pure, no side effects)
def validate_word(word: TextWord) -> None:
    if not word.text or not word.text.strip():
        raise ValueError("TextWord text must be non-empty")
    if not _is_finite(word.bbox.x) or not _is_finite(word.bbox.y) or not _is_finite(word.bbox.width) or not _is_finite(word.bbox.height):
        raise ValueError("TextWord bbox must be finite")
    if word.bbox.width <= 0 or word.bbox.height <= 0:
        raise ValueError("TextWord bbox must have positive size")
    if word.confidence is not None:
        if not _is_finite(word.confidence) or not (0.0 <= word.confidence <= 1.0):
            raise ValueError("TextWord confidence must be None or in [0,1]")
    if word.page_index < 0:
        raise ValueError("TextWord page_index must be >=0")
    if not word.id:
        raise ValueError("TextWord id must be non-empty")


def validate_page(page: TextPage) -> None:
    if page.width <= 0 or page.height <= 0:
        raise ValueError("TextPage width/height must be >0")
    if page.page_index < 0:
        raise ValueError("TextPage page_index must be >=0")
    if not _is_finite(page.width) or not _is_finite(page.height):
        raise ValueError("TextPage dimensions must be finite")
    for w in page.words:
        if w.page_index != page.page_index:
            raise ValueError(f"Word {w.id} page_index {w.page_index} != page {page.page_index}")
        if w.coordinate_space != page.coordinate_space:
            raise ValueError(f"Word {w.id} coordinate_space mismatch page")
        if w.source != page.source and page.source != TextSource.MIXED:
            # Allow mixed page? For phase 4.2 per-page source is authoritative; layer-level MIXED handles cross-page mix.
            # Within a single page source must be uniform
            raise ValueError(f"Word {w.id} source {w.source} != page source {page.source}")
        # bounds with tolerance
        if not (
            -_BOUNDS_TOL <= w.bbox.x <= page.width + _BOUNDS_TOL
            and -_BOUNDS_TOL <= w.bbox.y <= page.height + _BOUNDS_TOL
            and w.bbox.x + w.bbox.width <= page.width + _BOUNDS_TOL + _BOUNDS_EPS
            and w.bbox.y + w.bbox.height <= page.height + _BOUNDS_TOL + _BOUNDS_EPS
        ):
            raise ValueError(f"Word {w.id} bbox {w.bbox} out of page bounds {page.width}x{page.height}")
    for line in page.lines:
        if line.page_index != page.page_index:
            raise ValueError(f"Line {line.id} page_index mismatch")
        if line.coordinate_space != page.coordinate_space:
            raise ValueError(f"Line {line.id} coordinate_space mismatch")
        if line.source != page.source and page.source != TextSource.MIXED:
            raise ValueError(f"Line {line.id} source mismatch")
        for w in line.words:
            if w not in page.words:
                # Allow word objects by identity/equality; if line words are copies, check id equality
                if w.id not in {pw.id for pw in page.words}:
                    raise ValueError(f"Line {line.id} word {w.id} not in page words")
            if w.page_index != line.page_index:
                raise ValueError(f"Line word {w.id} page mismatch")


def validate_layer(layer: TextLayer) -> None:
    for p in layer.pages:
        validate_page(p)
    # ids unique
    ids: set[str] = set()
    for p in layer.pages:
        for w in p.words:
            if w.id in ids:
                raise ValueError(f"Duplicate id {w.id}")
            ids.add(w.id)
        for line in p.lines:
            if line.id in ids:
                raise ValueError(f"Duplicate id {line.id}")
            ids.add(line.id)
