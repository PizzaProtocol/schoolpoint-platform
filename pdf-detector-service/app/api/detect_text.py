"""Text Layer API — Phase 4.7.

POST /api/detect-text returns canonical TextLayer for PDF/image.
Uses DocumentTextService as single source of truth, not duplicate extraction.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.exceptions import InvalidPdfError, PdfLimitExceededError
from app.services.async_runner import DetectionTimeoutError, run_blocking_with_timeout
from app.services.pdf_renderer import validate_pdf_limits
from app.services.image_preprocessing import ALLOWED_IMAGE_MIMES, validate_and_decode_image
from app.text.document_text_service import DocumentTextService
from app.text.types import CoordinateSpace, TextSource

router = APIRouter(prefix="/api", tags=["text"])
logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 50 * 1024 * 1024
DETECTION_TIMEOUT_MS = 30000

_text_service = DocumentTextService()


class TextWordResponse(BaseModel):
    id: str
    text: str
    bbox: dict[str, float]  # x,y,width,height
    confidence: float | None = None
    language: str | None = None


class TextLineResponse(BaseModel):
    id: str
    text: str
    bbox: dict[str, float]
    words: list[TextWordResponse]


class TextPageResponse(BaseModel):
    pageIndex: int
    width: float
    height: float
    coordinateSpace: str
    source: str
    lines: list[TextLineResponse]
    wordCount: int = 0
    lineCount: int = 0


class DocumentInfo(BaseModel):
    pageCount: int
    source: str
    language: str | None = None


class DetectTextResponse(BaseModel):
    document: DocumentInfo
    pages: list[TextPageResponse]
    diagnostics: dict[str, Any] = Field(default_factory=dict)


def _detect_mime(data: bytes, content_type: str | None) -> str | None:
    if content_type:
        ct = content_type.split(";")[0].strip().lower()
        if ct in ALLOWED_IMAGE_MIMES or ct == "application/pdf" or ct == "image/jpg":
            return ct
    if data.startswith(b"%PDF"):
        return "application/pdf"
    from app.services.image_preprocessing import _detect_mime_by_magic

    m = _detect_mime_by_magic(data)
    if m:
        return m
    return content_type


@router.post("/detect-text", response_model=DetectTextResponse)
async def detect_text(file: UploadFile = File(...)) -> DetectTextResponse:
    chunks: list[bytes] = []
    total = 0
    while chunk := await file.read(1024 * 1024):
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail={"code": "FILE_TOO_LARGE", "message": f"File exceeds {MAX_UPLOAD_BYTES // (1024*1024)} MB"})
        chunks.append(chunk)
    data = b"".join(chunks)
    if len(data) == 0:
        raise HTTPException(status_code=422, detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty"})

    detected_mime = _detect_mime(data, file.content_type)
    if detected_mime == "image/jpg":
        detected_mime = "image/jpeg"
    is_pdf = detected_mime == "application/pdf" or data.startswith(b"%PDF")
    is_image = detected_mime in ALLOWED_IMAGE_MIMES
    if not is_pdf and not is_image:
        raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": f"Expected PDF or image, got {detected_mime or file.content_type}"})

    t0 = time.monotonic()
    try:
        if is_pdf:
            validate_pdf_limits(data)
            try:
                layer = await run_blocking_with_timeout(
                    _text_service.extract_pdf,
                    data,
                    timeout_ms=DETECTION_TIMEOUT_MS,
                )
            except DetectionTimeoutError:
                raise HTTPException(status_code=504, detail={"code": "DETECTION_TIMEOUT", "message": f"Text extraction exceeded {DETECTION_TIMEOUT_MS}ms"})
            except InvalidPdfError as e:
                raise HTTPException(status_code=422, detail={"code": "INVALID_PDF", "message": str(e)}) from e
            except Exception as e:
                logger.exception("detect-text pdf error")
                raise HTTPException(status_code=500, detail={"code": "INTERNAL_ERROR", "message": "Internal error"}) from e
        else:
            # image
            try:
                decoded = validate_and_decode_image(data, detected_mime)
            except ValueError as ve:
                msg = str(ve)
                if msg.startswith("UNSUPPORTED_FORMAT"):
                    raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": msg})
                if msg.startswith("IMAGE_TOO_LARGE") or msg.startswith("IMAGE_DIMENSION"):
                    raise HTTPException(status_code=413, detail={"code": "IMAGE_TOO_LARGE", "message": msg})
                if msg.startswith("DECOMPRESSION_BOMB"):
                    raise HTTPException(status_code=413, detail={"code": "DECOMPRESSION_BOMB", "message": msg})
                raise HTTPException(status_code=422, detail={"code": "INVALID_IMAGE", "message": msg})
            try:
                layer = await run_blocking_with_timeout(
                    _text_service.extract_image,
                    decoded,
                    timeout_ms=DETECTION_TIMEOUT_MS,
                )
            except DetectionTimeoutError:
                raise HTTPException(status_code=504, detail={"code": "DETECTION_TIMEOUT", "message": f"Text extraction exceeded {DETECTION_TIMEOUT_MS}ms"})
            except Exception as e:
                logger.exception("detect-text image error")
                raise HTTPException(status_code=500, detail={"code": "INTERNAL_ERROR", "message": "Internal error"}) from e

        pages_resp: list[TextPageResponse] = []
        for page in layer.pages:
            lines_resp: list[TextLineResponse] = []
            for line in page.lines:
                words_resp = [
                    TextWordResponse(
                        id=w.id,
                        text=w.text,
                        bbox={"x": w.bbox.x, "y": w.bbox.y, "width": w.bbox.width, "height": w.bbox.height},
                        confidence=w.confidence,
                        language=w.language,
                    )
                    for w in line.words
                ]
                lines_resp.append(
                    TextLineResponse(
                        id=line.id,
                        text=line.text,
                        bbox={"x": line.bbox.x, "y": line.bbox.y, "width": line.bbox.width, "height": line.bbox.height},
                        words=words_resp,
                    )
                )
            pages_resp.append(
                TextPageResponse(
                    pageIndex=page.page_index,
                    width=page.width,
                    height=page.height,
                    coordinateSpace=page.coordinate_space.value,
                    source=page.source.value,
                    lines=lines_resp,
                    wordCount=len(page.words),
                    lineCount=len(page.lines),
                )
            )

        diag = dict(layer.diagnostics) if layer.diagnostics else {}
        diag["processing_time_ms"] = round((time.monotonic() - t0) * 1000, 2)
        # Determine document source
        doc_source = layer.source.value if isinstance(layer.source, TextSource) else str(layer.source)
        return DetectTextResponse(
            document=DocumentInfo(pageCount=len(pages_resp), source=doc_source, language=layer.language),
            pages=pages_resp,
            diagnostics=diag,
        )
    except HTTPException:
        raise
    except PdfLimitExceededError as e:
        raise HTTPException(status_code=413, detail={"code": e.code, "message": str(e)}) from e
    except InvalidPdfError as e:
        raise HTTPException(status_code=422, detail={"code": "INVALID_PDF", "message": str(e)}) from e
    except Exception as e:
        logger.exception("Unexpected detect-text error")
        raise HTTPException(status_code=500, detail={"code": "INTERNAL_ERROR", "message": "Internal error"}) from e
