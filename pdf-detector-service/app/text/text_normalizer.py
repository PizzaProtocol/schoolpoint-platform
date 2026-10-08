"""TextNormalizer — Phase 4.2 pure data transform.

OcrWord (adapter) -> TextWord (domain)
PDF native bbox (top-left pt) -> TextWord (canonical bottom-left)
No PhotoTransform, no numpy, no fitz page stored.

IDs deterministic: page:{page_index}:word:{index} and line:{index}
"""
from __future__ import annotations

import math
from typing import Any

from app.schemas.detection import PdfRect
from app.text.coords import image_bbox_to_rect, pdf_top_left_bbox_to_canonical
from app.text.ocr_engine import OcrWord
from app.text.types import CoordinateSpace, TextSource, TextWord


def _validate_ocr_word_dict(raw: dict[str, Any]) -> tuple[str, list[float], float]:
    text = raw.get("text", "")
    if not isinstance(text, str):
        text = str(text)
    text = text.strip()
    if not text:
        raise ValueError("empty text")
    bbox = raw.get("bbox")
    if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
        raise ValueError("bbox must be 4")
    x0, y0, x1, y1 = (float(v) for v in bbox)
    if not all(math.isfinite(v) for v in (x0, y0, x1, y1)):
        raise ValueError("bbox not finite")
    w = x1 - x0
    h = y1 - y0
    # allow swapped -> normalizer will handle via image_bbox_to_rect but for validation ensure width>0
    if not (x1 > x0 and y1 > y0):
        # try swapped
        if x0 > x1:
            x0, x1 = x1, x0
        if y0 > y1:
            y0, y1 = y1, y0
        w = x1 - x0
        h = y1 - y0
    if not (w > 0 and h > 0):
        raise ValueError("non-positive bbox")
    conf_raw = raw.get("confidence", 0.9)
    try:
        conf = float(conf_raw) if conf_raw is not None else 0.9
    except Exception:
        conf = 0.9
    if not math.isfinite(conf):
        conf = 0.9
    conf = max(0.0, min(1.0, conf))
    return text, [x0, y0, x1, y1], conf


def normalize_ocr_word(
    ocr_word: OcrWord | dict[str, Any],
    *,
    page_index: int,
    word_index: int,
    language: str | None = None,
    coordinate_space: CoordinateSpace = CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
) -> TextWord:
    """OcrWord -> TextWord.

    Default coordinate_space is IMAGE_PIXELS_TOP_LEFT (processed image).
    For scanned PDF future phase, caller may pass PDF_POINTS_BOTTOM_LEFT
    after applying external transform, but normalizer stays pure — it just
    sets the space flag, does not compute transform.
    """
    if page_index < 0:
        raise ValueError("page_index must be >=0")
    # OcrWord is TypedDict, but accept dict
    d: dict[str, Any] = dict(ocr_word)  # type: ignore[arg-type]
    text, bbox_list, conf = _validate_ocr_word_dict(d)
    x0, y0, x1, y1 = bbox_list
    if coordinate_space == CoordinateSpace.IMAGE_PIXELS_TOP_LEFT:
        rect = image_bbox_to_rect(x0, y0, x1, y1)
    elif coordinate_space == CoordinateSpace.PDF_POINTS_BOTTOM_LEFT:
        # Caller already transformed to PDF canonical bbox but still in [x0,y0,x1,y1] top-left?
        # For this pure helper we treat same as image -> rect then mark space.
        # Future Phase 4.4 will pre-map via PhotoTransform before calling.
        # So we just create rect without page_height conversion here; for PDF we need page_height.
        # To keep pure, require caller to have supplied already-canonical PdfRect; we simple map.
        # For now reuse image mapping (x,y,w,h) and set space.
        rect = image_bbox_to_rect(x0, y0, x1, y1)
    else:
        rect = image_bbox_to_rect(x0, y0, x1, y1)
    wid = f"page:{page_index}:word:{word_index}"
    return TextWord(
        id=wid,
        text=text,
        bbox=rect,
        confidence=conf,
        source=TextSource.OCR,
        coordinate_space=coordinate_space,
        page_index=page_index,
        language=language,
    )


def normalize_ocr_words(
    ocr_words: list[OcrWord | dict[str, Any]],
    *,
    page_index: int,
    language: str | None = None,
    coordinate_space: CoordinateSpace = CoordinateSpace.IMAGE_PIXELS_TOP_LEFT,
) -> tuple[TextWord, ...]:
    out: list[TextWord] = []
    for idx, w in enumerate(ocr_words):
        try:
            out.append(
                normalize_ocr_word(w, page_index=page_index, word_index=idx, language=language, coordinate_space=coordinate_space)
            )
        except ValueError:
            continue
    return tuple(out)


def normalize_pdf_word(
    bbox_top_left: list[float] | tuple[float, ...],
    text: str,
    *,
    page_index: int,
    page_height: float,
    page_width: float | None = None,  # unused for validation, reserved
    word_index: int,
    confidence: float | None = None,
    language: str | None = None,
) -> TextWord:
    """PDF native [x0,y0,x1,y1] top-left pt + text -> TextWord canonical."""
    if page_index < 0:
        raise ValueError("page_index must be >=0")
    if not text or not text.strip():
        raise ValueError("text must be non-empty")
    if len(bbox_top_left) != 4:
        raise ValueError("bbox must be 4")
    x0, y0, x1, y1 = (float(v) for v in bbox_top_left)
    if not all(math.isfinite(v) for v in (x0, y0, x1, y1, page_height)):
        raise ValueError("coords must be finite")
    rect = pdf_top_left_bbox_to_canonical(x0, y0, x1, y1, page_height)
    if confidence is not None:
        if not math.isfinite(confidence) or not (0.0 <= confidence <= 1.0):
            raise ValueError("confidence must be None or in [0,1]")
    wid = f"page:{page_index}:word:{word_index}"
    return TextWord(
        id=wid,
        text=text.strip(),
        bbox=rect,
        confidence=confidence,
        source=TextSource.PDF_NATIVE,
        coordinate_space=CoordinateSpace.PDF_POINTS_BOTTOM_LEFT,
        page_index=page_index,
        language=language,
    )
