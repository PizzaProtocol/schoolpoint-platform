from __future__ import annotations

from collections.abc import Iterator

import numpy as np
import fitz

from app.exceptions import InvalidPdfError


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
        scale = dpi / 72.0
        mat = fitz.Matrix(scale, scale)

        for page in doc:
            page_rect = page.rect
            page_width_pt = page_rect.width
            page_height_pt = page_rect.height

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
        page = doc[page_index]
        page_rect = page.rect
        page_width_pt = page_rect.width
        page_height_pt = page_rect.height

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
        return len(doc)
    finally:
        doc.close()
