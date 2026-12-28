from __future__ import annotations

from collections.abc import Iterator
import math

import numpy as np
import fitz

from app.detector.config import DetectorConfig
from app.exceptions import InvalidPdfError, PdfLimitExceededError
from app.settings import settings



def assert_pdf_page_count(page_count: int) -> None:
    """Reject PDFs above the configured page-count safety limit."""
    limit = int(settings.max_pdf_pages)
    if page_count > limit:
        raise PdfLimitExceededError(
            "PDF_TOO_MANY_PAGES",
            f"PDF has {page_count} pages; maximum allowed is {limit}",
        )


def check_page_render_limits(width_pt: float, height_pt: float, dpi: int) -> None:
    """Reject pages whose rendered bitmap would exceed configured pixel/side limits."""
    if not (math.isfinite(width_pt) and math.isfinite(height_pt)) or width_pt <= 0 or height_pt <= 0:
        raise InvalidPdfError("Invalid PDF page dimensions")
    scale = dpi / 72.0
    width_px = max(1, int(math.ceil(width_pt * scale)))
    height_px = max(1, int(math.ceil(height_pt * scale)))
    max_pixels = int(settings.max_pdf_page_pixels)
    max_side = int(settings.max_pdf_page_dimension_px)
    if width_px > max_side or height_px > max_side or width_px * height_px > max_pixels:
        raise PdfLimitExceededError(
            "PDF_PAGE_TOO_LARGE",
            f"Rendered page {width_px}x{height_px}px at {dpi} DPI exceeds safety limits "
            f"(max {max_pixels} pixels, max side {max_side}px)",
        )


def validate_pdf_limits(pdf_bytes: bytes, dpi: int | None = None) -> int:
    """Validate page count and per-page render dimensions before heavy processing."""
    effective_dpi = dpi if dpi is not None else DetectorConfig().dpi
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except (fitz.FileDataError, fitz.EmptyFileError) as e:
        raise InvalidPdfError(f"Unable to parse PDF: {e}") from e
    try:
        page_count = len(doc)
        assert_pdf_page_count(page_count)
        for index in range(page_count):
            page = doc[index]
            check_page_render_limits(float(page.rect.width), float(page.rect.height), effective_dpi)
        return page_count
    finally:
        doc.close()

def _pixmap_to_grayscale(pix: fitz.Pixmap) -> np.ndarray:
    """Convert a PyMuPDF Pixmap to a grayscale numpy array.

    Contract:
        - Accepts 3-channel (RGB) or 4-channel (RGBA) pixmaps.
        - For RGBA, alpha channel is discarded (first 3 channels used).
        - Raises ValueError for any other channel count.
        - Grayscale conversion uses arithmetic mean of RGB channels.
    """
    channels = pix.n
    samples = np.frombuffer(pix.samples, dtype=np.uint8)

    if channels == 3:
        img = samples.reshape(pix.height, pix.width, 3)
    elif channels == 4:
        img = samples.reshape(pix.height, pix.width, 4)[:, :, :3]
    else:
        raise ValueError(f"Unsupported pixmap channels: {channels}, expected 3 or 4")

    return np.mean(img, axis=2).astype(np.uint8)


def render_pdf_pages_to_grayscale(
    pdf_bytes: bytes, dpi: int = 150,
) -> Iterator[tuple[np.ndarray, float, float]]:
    """Render all PDF pages to grayscale in a single document open.

    Contract:
        - dpi must be > 0.
        - Yields (gray_image, page_width_pt, page_height_pt) per page.
    """
    if dpi <= 0:
        raise ValueError(f"dpi must be positive, got {dpi}")

    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except (fitz.FileDataError, fitz.EmptyFileError) as e:
        raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

    try:
        assert_pdf_page_count(len(doc))
        scale = dpi / 72.0
        mat = fitz.Matrix(scale, scale)

        for page in doc:
            page_rect = page.rect
            page_width_pt = page_rect.width
            page_height_pt = page_rect.height
            check_page_render_limits(float(page_width_pt), float(page_height_pt), dpi)

            pix = page.get_pixmap(matrix=mat, alpha=False)
            gray = _pixmap_to_grayscale(pix)

            yield gray, page_width_pt, page_height_pt
    finally:
        doc.close()


def render_page_to_grayscale(
    pdf_bytes: bytes, page_index: int, dpi: int = 150
) -> tuple[np.ndarray, float, float]:
    """Render a single PDF page to a grayscale numpy array.

    Contract:
        - dpi must be > 0.
        - Returns (gray_image, page_width_pt, page_height_pt).
    """
    if dpi <= 0:
        raise ValueError(f"dpi must be positive, got {dpi}")

    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except (fitz.FileDataError, fitz.EmptyFileError) as e:
        raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

    try:
        assert_pdf_page_count(len(doc))
        page = doc[page_index]
        page_rect = page.rect
        page_width_pt = page_rect.width
        page_height_pt = page_rect.height
        check_page_render_limits(float(page_width_pt), float(page_height_pt), dpi)

        scale = dpi / 72.0
        mat = fitz.Matrix(scale, scale)
        pix = page.get_pixmap(matrix=mat, alpha=False)

        gray = _pixmap_to_grayscale(pix)

        return gray, page_width_pt, page_height_pt
    finally:
        doc.close()


def get_page_count(pdf_bytes: bytes) -> int:
    """Return the number of pages in a PDF."""
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except (fitz.FileDataError, fitz.EmptyFileError) as e:
        raise InvalidPdfError(f"Unable to parse PDF: {e}") from e

    try:
        count = len(doc)
        assert_pdf_page_count(count)
        return count
    finally:
        doc.close()
