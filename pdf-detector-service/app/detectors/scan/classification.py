"""Per-page document classification for the scan-aware pipeline.

Deterministic, threshold-based, content-blind classification of a rendered
PDF page into DIGITAL / RASTER / MIXED. Decides ONLY whether the page is a
good candidate for the scan composition layer; it never influences the
digital pipeline and the toggle ``scan_aware_detection_enabled`` never
changes the classification itself.

Safety properties
-----------------
- A blank page and any ambiguous page fall back to DIGITAL (the existing
  pipeline is the safe default).
- RASTER requires concrete image evidence (a page-width embedded scan
  image), never a bare OCR sentence — a vector form with spurious OCR
  output is not a scan.
- MIXED requires meaningful native text AND a large embedded image.
- No filename / document / coordinate-specific rules, no ml, no state.
"""
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class PageKind(str, Enum):
    """Per-page document kind used to route scan-aware detection."""

    DIGITAL = "DIGITAL"
    RASTER = "RASTER"
    MIXED = "MIXED"


# Meaningful native text: more than a stray label/word. Mirrors the spirit
# of DocumentTextService._has_meaningful_text (min_chars=10 / min_words=2).
MEANINGFUL_NATIVE_WORDS = 2
MEANINGFUL_NATIVE_CHARS = 10

# Minimum fraction of dark pixels (<200) to consider the page as carrying
# rendered content at all (blank-page fallback guard).
INK_CONTENT_MIN = 0.005

# Image-coverage gates (fraction of the page area covered by embedded
# images). A RASTER page is dominated by one scan image; a MIXED page
# combines real native text with a large image region (a half-page worksheet
# screenshot still counts as a large image, while a small decorative photo
# stays DIGITAL).
RASTER_MIN_IMAGE_RATIO = 0.25
MIXED_MIN_IMAGE_RATIO = 0.40


@dataclass(frozen=True)
class PageSignals:
    """Content signals for one page, collected from fitz + render + text."""

    page_index: int
    native_words: int
    native_chars: int
    image_blocks: int
    image_coverage_ratio: float
    drawing_items: int
    ink_coverage: float
    ocr_words: int


class PageClassifier:
    """Classify one page from ``PageSignals`` (pure, deterministic)."""

    def classify(self, signals: PageSignals) -> PageKind:
        has_content = (
            signals.image_blocks > 0
            or signals.drawing_items > 0
            or signals.ink_coverage > INK_CONTENT_MIN
            or signals.native_chars > 0
            or signals.ocr_words > 0
        )
        if not has_content:
            return PageKind.DIGITAL

        meaningful_native = (
            signals.native_words >= MEANINGFUL_NATIVE_WORDS
            and signals.native_chars >= MEANINGFUL_NATIVE_CHARS
        )

        if meaningful_native:
            if signals.image_coverage_ratio >= MIXED_MIN_IMAGE_RATIO:
                return PageKind.MIXED
            return PageKind.DIGITAL

        # No meaningful native text. RASTER only with concrete image
        # evidence; anything ambiguous stays DIGITAL (existing pipeline).
        if signals.image_coverage_ratio >= RASTER_MIN_IMAGE_RATIO:
            return PageKind.RASTER
        return PageKind.DIGITAL