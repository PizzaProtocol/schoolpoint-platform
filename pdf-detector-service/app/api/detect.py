"""Unified Document Detection API — PDF + raster images.

POST /api/detect-fields accepts:
  application/pdf
  image/png, image/jpeg, image/webp, image/tiff

Also maintains backward compatibility via /api/pdf/detect-fields.
"""
from __future__ import annotations

import asyncio
import hashlib
import logging
import time
from typing import Any

import fitz
from fastapi import APIRouter, File, HTTPException, UploadFile

from app.detector.config import DetectorConfig
from app.exceptions import InvalidPdfError, PdfLimitExceededError
from app.services.async_runner import DetectionTimeoutError, run_blocking_with_timeout
from app.services.pdf_renderer import validate_pdf_limits
from app.schemas.detection import DetectionResponse
from app.services.detector_service import DetectorService, _deduplicate_fields
from app.services.image_detection import ImageDetectionEngine
from app.services.image_preprocessing import (
    ALLOWED_IMAGE_MIMES,
    MAX_IMAGE_PIXELS,
    validate_and_decode_image,
    preprocess_for_detection,
)

router = APIRouter(prefix="/api", tags=["detect"])
logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
_detector_service = DetectorService()
_image_engine = ImageDetectionEngine()
_cfg = DetectorConfig()

# For image timeout guard (simple)
DETECTION_TIMEOUT_MS = 30000


def _detect_mime_from_bytes(data: bytes, content_type: str | None) -> str | None:
    # Try content_type first if in allowed list
    if content_type:
        ct = content_type.split(";")[0].strip().lower()
        if ct in ALLOWED_IMAGE_MIMES or ct == "application/pdf" or ct == "image/jpg":
            return ct
    # Check PDF magic
    if data.startswith(b"%PDF"):
        return "application/pdf"
    # Try image magic via preprocessing helper
    from app.services.image_preprocessing import _detect_mime_by_magic
    m = _detect_mime_by_magic(data)
    if m:
        return m
    return content_type


def _map_image_fields_to_api(
    fields_pt: list[dict[str, Any]],
    page,
) -> list[dict[str, Any]]:
    # Use engine's mapping
    return ImageDetectionEngine.map_fields_to_original(fields_pt, page)


@router.post("/detect-fields", response_model=DetectionResponse)
async def detect_fields_unified(file: UploadFile = File(...)) -> DetectionResponse:
    """Unified detection for PDF and raster images."""
    # MIME detection not only by extension
    # Read file with size guard
    chunks: list[bytes] = []
    total = 0
    while chunk := await file.read(1024 * 1024):
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail={"code": "FILE_TOO_LARGE", "message": f"File exceeds {MAX_UPLOAD_BYTES // (1024*1024)} MB limit"})
        chunks.append(chunk)
    data = b"".join(chunks)
    if len(data) == 0:
        raise HTTPException(status_code=422, detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty"})

    content_type = file.content_type
    # file.filename may have extension; but MIME/content validation is primary
    detected_mime = _detect_mime_from_bytes(data, content_type)
    # Normalize jpg
    if detected_mime == "image/jpg":
        detected_mime = "image/jpeg"

    is_pdf = detected_mime == "application/pdf" or data.startswith(b"%PDF")
    is_image = detected_mime in ALLOWED_IMAGE_MIMES

    if not is_pdf and not is_image:
        # Use 415 for unsupported media type
        raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": f"Expected application/pdf or image/*, got {detected_mime or content_type}"})

    t0 = time.monotonic()

    try:
        if is_pdf:
            validate_pdf_limits(data)
            try:
                all_fields, dedup_diag = await run_blocking_with_timeout(
                    _detector_service.detect_all,
                    data,
                    timeout_ms=DETECTION_TIMEOUT_MS,
                )
            except DetectionTimeoutError:
                logger.warning("PDF detection timeout after %dms", DETECTION_TIMEOUT_MS)
                raise HTTPException(status_code=504, detail={"code": "DETECTION_TIMEOUT", "message": f"Detection exceeded {DETECTION_TIMEOUT_MS}ms"})
            # PDF path — reuse existing DetectorService for full pipeline (includes vector/text/ocr + dedup + grouping)
            # This ensures PDF regression remains identical
            # (already obtained above)
            raw_lines = dedup_diag.pop("_raw_lines", []) if isinstance(dedup_diag, dict) else []
            # Apply geometric clipping as in pdf.py (preserve geometry)
            from app.api.pdf import apply_geometric_clipping
            final_fields = apply_geometric_clipping(all_fields, data)
            # Standard height override (same as pdf.py)
            STANDARD_INPUT_HEIGHT = 15.0
            for _field in final_fields:
                _rect = _field.get("rect") if isinstance(_field, dict) else None
                if isinstance(_rect, dict):
                    _ct = _field.get("candidateType") or _field.get("type")
                    _src = _field.get("source", "")
                    if _src == "CHECKBOX" or _ct == "CHECKBOX":
                        continue
                    _is_line = (
                        _ct in ("HORIZONTAL_LINE", "INLINE_BLANK", "STANDALONE")
                        or _src in ("OPENCV", "UNDERSCORE", "DOTTED", "VECTOR", "TEXT_CONTEXT", "OCR")
                        or _ct in ("TEXT_BLANK", "DOTTED_BLANK", "VECTOR_LINE")
                    )
                    if _is_line:
                        _rect["height"] = STANDARD_INPUT_HEIGHT

            # Build diagnostics similar to pdf.py
            # Need counts
            underscore_count = sum(1 for f in all_fields if f.get("source") == "UNDERSCORE")
            opencv_count = sum(1 for f in all_fields if f.get("source") == "OPENCV")
            dotted_count = sum(1 for f in all_fields if f.get("source") == "DOTTED")
            ocr_count = sum(1 for f in all_fields if f.get("source") == "OCR")
            vector_count = sum(1 for f in all_fields if f.get("source") == "VECTOR")
            checkbox_count = sum(1 for f in all_fields if f.get("source") == "CHECKBOX" or f.get("type") == "CHECKBOX")
            reason_counts: dict[str, int] = {}
            for removal in dedup_diag.get("dedup_removals", []):
                reason = removal.get("reason", "UNKNOWN")
                reason_counts[reason] = reason_counts.get(reason, 0) + 1

            # Page dimensions for PDF
            try:
                doc = fitz.open(stream=data, filetype="pdf")
                try:
                    pages_info = [{"pageIndex": i, "width": float(doc[i].rect.width), "height": float(doc[i].rect.height)} for i in range(len(doc))]
                finally:
                    doc.close()
            except Exception:
                pages_info = []

            # Convert fields to DetectedField shape; height already set
            # Ensure each field has page, rect, confidence, type, source
            # Diagnostics
            diagnostics = {
                "sourceType": "PDF",
                "pages": pages_info,
                "total_candidates": len(final_fields),
                "underscore_candidates": underscore_count,
                "opencv_candidates": opencv_count,
                "dotted_candidates": dotted_count,
                "ocr_candidates": ocr_count,
                "vector_candidates": vector_count,
                "checkbox_candidates": checkbox_count,
                "checkbox_fields": checkbox_count,
                "text_fields": len(final_fields) - checkbox_count,
                "candidates": [],
                "reason_counts": reason_counts,
                "processing_time_ms": round((time.monotonic() - t0) * 1000, 2),
                "image_dimensions": None,
                **dedup_diag,
            }
            # Add logging without image data
            logger.info("detect pdf sourceType=PDF pages=%d fields=%d lines=%d time=%.1fms", len(pages_info), len(final_fields), len(raw_lines), diagnostics["processing_time_ms"])
            return DetectionResponse(fields=final_fields, diagnostics=diagnostics, lines=raw_lines)

        else:
            # IMAGE path — unified raster engine, request-local DecodedImage (no globals)
            try:
                decoded = validate_and_decode_image(data, detected_mime)
                # DecodedImage supports attribute access and tuple unpack
                gray_orig = decoded.gray_original
                gray_det = decoded.gray_det
                orig_w = decoded.orig_width
                orig_h = decoded.orig_height
                det_w = decoded.det_width
                det_h = decoded.det_height
                was_resized = decoded.was_resized
                mime = decoded.mime
                photo_transform = decoded.photo_transform
                pd = decoded.photo_diagnostics
            except ValueError as ve:
                msg = str(ve)
                if msg.startswith("UNSUPPORTED_FORMAT"):
                    raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": msg})
                if msg.startswith("IMAGE_TOO_LARGE") or msg.startswith("IMAGE_DIMENSION_TOO_LARGE"):
                    raise HTTPException(status_code=413, detail={"code": "IMAGE_TOO_LARGE", "message": msg})
                if msg.startswith("DECOMPRESSION_BOMB"):
                    raise HTTPException(status_code=413, detail={"code": "DECOMPRESSION_BOMB", "message": "Image is too large or is a decompression bomb"})
                if msg.startswith("CORRUPT_IMAGE") or msg.startswith("EMPTY_FILE") or msg.startswith("INVALID_DIMENSIONS"):
                    raise HTTPException(status_code=422, detail={"code": "INVALID_IMAGE", "message": msg})
                raise HTTPException(status_code=422, detail={"code": "INVALID_IMAGE", "message": msg})

            # Preprocess hook — now identity (photo pipeline already in validate_and_decode_image)
            gray_det = preprocess_for_detection(gray_det)

            # Build photo diagnostics dict explicitly from request-local pd
            photo_diag_dict: dict[str, Any] = {}
            photo_timings: dict[str, Any] = {}
            if pd is not None:
                photo_diag_dict = {
                    "orientationCorrected": bool(getattr(pd, "orientationCorrected", False)),
                    "deskewApplied": bool(getattr(pd, "deskewApplied", False)),
                    "deskewAngle": float(getattr(pd, "deskewAngle", 0.0) or 0.0),
                    "perspectiveCorrected": bool(getattr(pd, "perspectiveCorrected", False)),
                    "perspectiveConfidence": float(getattr(pd, "perspectiveConfidence", 0.0) or 0.0),
                    "illuminationNormalized": bool(getattr(pd, "illuminationNormalized", False)),
                    "wasResized": was_resized,
                }
                photo_timings = dict(getattr(pd, "timings_ms", {}) or {})

            # Wrap as ImagePage with explicit transform for inverse mapping (avoid global race)
            pages = _image_engine.image_to_pages(gray_orig, gray_det, orig_w, orig_h, det_w, det_h, was_resized, mime, photo_transform=photo_transform, photo_diag=pd, color_det=decoded.color_det)
            page = pages[0]

            # Run raster detectors with timeout guard (same 30s limit as PDF)
            try:
                fields_pt, raster_diag = await run_blocking_with_timeout(
                    _image_engine.detect_on_pages,
                    pages,
                    timeout_ms=DETECTION_TIMEOUT_MS,
                )
            except DetectionTimeoutError:
                logger.warning("IMAGE detection timeout after %dms mime=%s dims=%dx%d", DETECTION_TIMEOUT_MS, mime, orig_w, orig_h)
                raise HTTPException(status_code=504, detail={"code": "DETECTION_TIMEOUT", "message": f"Detection exceeded {DETECTION_TIMEOUT_MS}ms"})

            # ML IMAGE provider (Stage 1: shadow by default; never touches the
            # PDF branch — this block lives in the IMAGE branch only).
            # Shadow precedence: shadow=true always wins (final fields stay
            # pure OpenCV); pool inclusion requires enabled=true,shadow=false.
            from app.detectors.image.fusion import (
                merge_ml_dicts_into_pool,
                ml_candidate_to_dict,
            )
            from app.detectors.image.ml_config import MLDetectorConfig
            from app.detectors.image.ml_provider import MLImageFieldDetector
            ml_cfg = MLDetectorConfig.from_env()
            ml_cands_pt: list = []
            ml_stats: dict[str, Any] = {
                "ml_enabled": ml_cfg.enabled,
                "ml_shadow": ml_cfg.shadow,
                "ml_available": False,
                "ml_model": ml_cfg.model_path,
                "ml_candidates": 0,
                "ml_checkbox": 0,
                "ml_text": 0,
                "ml_inference_ms": None,
                "ml_error": None,
            }
            ml_dicts_pt: list[dict[str, Any]] = []
            if ml_cfg.active:
                try:
                    _ml_provider = MLImageFieldDetector(_cfg, ml_cfg)
                    ml_cands_pt, _ml_run_stats = await asyncio.to_thread(
                        _ml_provider.detect_with_diagnostics, page
                    )
                    ml_stats.update({
                        "ml_available": bool(_ml_run_stats.get("ml_available", False)),
                        "ml_candidates": len(ml_cands_pt),
                        "ml_checkbox": sum(1 for c in ml_cands_pt if c.candidateType == "CHECKBOX"),
                        "ml_text": sum(1 for c in ml_cands_pt if c.candidateType != "CHECKBOX"),
                        "ml_inference_ms": _ml_run_stats.get("ml_inference_ms"),
                        "ml_error": _ml_run_stats.get("ml_error"),
                    })
                    ml_dicts_pt = [ml_candidate_to_dict(c) for c in ml_cands_pt]
                    if ml_cfg.enabled and not ml_cfg.shadow and ml_dicts_pt:
                        # Experimental production inclusion (benchmark-gated).
                        _merge_stats: dict[str, Any] = {}
                        fields_pt = merge_ml_dicts_into_pool(
                            fields_pt, ml_dicts_pt, iou_threshold=0.5, stats=_merge_stats
                        )
                        ml_stats.update(_merge_stats)
                except Exception as _ml_e:
                    logger.debug("ML image provider failed (shadow-safe): %s", _ml_e)
                    ml_stats["ml_error"] = f"{type(_ml_e).__name__}: {_ml_e}"[:200]

            # Deduplicate in detection pt space (reuse same logic as PDF)
            dedup_diag: dict[str, Any] = {}
            deduped_pt = _deduplicate_fields(fields_pt, iou_threshold=_cfg.dedup_iou_threshold, diagnostics=dedup_diag)

            # Logical grouping for image as well (multi-line answer areas)
            # Reuse same logic as DetectorService.detect_all but simplified
            checkbox_for_grouping = [f for f in deduped_pt if f.get("source") == "CHECKBOX" or f.get("type") == "CHECKBOX"]
            line_for_grouping = [f for f in deduped_pt if f not in checkbox_for_grouping]
            logical_fields_pt = deduped_pt
            grouping_diag: dict[str, Any] = {}
            if _cfg.logical_grouping_enabled and line_for_grouping:
                from app.schemas.detection import PdfRect as PdfRectModel
                from app.detectors.base import PdfFieldCandidate
                from app.services.logical_grouping import group_logical_fields as _group_logical
                cands = []
                for f in line_for_grouping:
                    r = f.get("rect", {})
                    try:
                        rect = PdfRectModel(x=float(r.get("x",0)), y=float(r.get("y",0)), width=float(r.get("width",0)), height=float(r.get("height",0)))
                    except Exception:
                        continue
                    cands.append(PdfFieldCandidate(pageIndex=int(f.get("page",0)), rect=rect, candidateType=str(f.get("candidateType") or f.get("source","UNKNOWN")), sources=[str(f.get("source","UNKNOWN"))], confidence=float(f.get("confidence",0.8)), metadata={"source": f.get("source")}))
                # page dims in pt for grouping clamp
                page_dims = {0: (page.page_width_pt, page.page_height_pt)}
                grouped = _group_logical(cands, _cfg, page_dimensions=page_dims)
                grouped_dicts = []
                for c in grouped:
                    grouped_dicts.append({"page": c.pageIndex, "rect": {"x": c.rect.x, "y": c.rect.y, "width": c.rect.width, "height": c.rect.height}, "confidence": c.confidence, "source": c.sources[0] if len(c.sources)==1 else "+".join(sorted(c.sources)), "type": "TEXT", "candidateType": c.candidateType, "group_size": c.metadata.get("group_size",1) if c.metadata.get("logical_group") else 1})
                grouping_diag = {"logical_grouping_enabled": True, "logical_groups": sum(1 for c in grouped if c.metadata.get("logical_group")), "logical_result_count": len(grouped_dicts)+len(checkbox_for_grouping)}
                logical_fields_pt = sorted(grouped_dicts + checkbox_for_grouping, key=lambda f: (f.get("page",0), f.get("rect",{}).get("y",0), f.get("rect",{}).get("x",0)))
            else:
                grouping_diag = {"logical_grouping_enabled": bool(_cfg.logical_grouping_enabled), "logical_groups": 0, "logical_result_count": len(logical_fields_pt)}

            # Standard height override for line fields (same as PDF) in pt space before mapping
            STANDARD_INPUT_HEIGHT = 15.0
            for _field in logical_fields_pt:
                _rect = _field.get("rect") if isinstance(_field, dict) else None
                if isinstance(_rect, dict):
                    _ct = _field.get("candidateType") or _field.get("type")
                    _src = _field.get("source","")
                    if _src == "CHECKBOX" or _ct == "CHECKBOX":
                        continue
                    _is_line = _ct in ("HORIZONTAL_LINE","INLINE_BLANK","STANDALONE","TEXT_FIELD") or _src in ("OPENCV","DOTTED","VECTOR","ML") or _ct in ("TEXT_BLANK","DOTTED_BLANK","VECTOR_LINE")
                    if _is_line:
                        _rect["height"] = STANDARD_INPUT_HEIGHT

            # Map to original image coords (top-left pixels)
            mapped_fields = _image_engine.map_fields_to_original(logical_fields_pt, page)

            # ML shadow comparison (diagnostics only — never alters fields).
            # Both sides share original-pixel coordinates here.
            if ml_cfg.active and ml_dicts_pt:
                try:
                    from app.detectors.image.fusion import shadow_compare_dicts
                    _ml_mapped = _image_engine.map_fields_to_original(ml_dicts_pt, page)
                    ml_stats.update(shadow_compare_dicts(mapped_fields, _ml_mapped))
                    ml_stats["ml_mapped"] = len(_ml_mapped)
                except Exception as _ml_cmp_e:
                    logger.debug("ML shadow compare failed: %s", _ml_cmp_e)

            # Build unified response
            pages_info = [{"pageIndex": 0, "width": orig_w, "height": orig_h}]
            # Merge photo preprocessing diagnostics
            # processed dims via page (may differ from orig due to perspective)
            proc_w = getattr(page, "processed_width", orig_w) or orig_w
            proc_h = getattr(page, "processed_height", orig_h) or orig_h
            diagnostics = {
                "sourceType": "IMAGE",
                "pages": pages_info,
                "total_candidates": len(mapped_fields),
                "opencv_candidates": raster_diag.get("raster_opencv",0),
                "dotted_candidates": raster_diag.get("raster_dotted",0),
                "checkbox_candidates": raster_diag.get("raster_checkbox",0),
                "checkbox_fields": sum(1 for f in mapped_fields if f.get("type")=="CHECKBOX"),
                "text_fields": sum(1 for f in mapped_fields if f.get("type")=="TEXT"),
                "candidates": [],
                "processing_time_ms": round((time.monotonic() - t0)*1000,2),
                "image_dimensions": {"width": orig_w, "height": orig_h, "det_width": det_w, "det_height": det_h, "was_resized": was_resized, "mime": mime},
                "processed_dimensions": {"width": proc_w, "height": proc_h},
                "preprocessing": photo_diag_dict,
                "photo_timings": photo_timings,
                "raster_time_ms": raster_diag.get("raster_time_ms"),
                "ml_shadow": ml_stats,
                **dedup_diag,
                **grouping_diag,
            }
            logger.info("detect image mime=%s dims=%dx%d proc=%dx%d det=%dx%d resized=%s deskew=%s perspective=%s illum=%s fields=%d time=%.1fms", mime, orig_w, orig_h, proc_w, proc_h, det_w, det_h, was_resized, photo_diag_dict.get("deskewApplied"), photo_diag_dict.get("perspectiveCorrected"), photo_diag_dict.get("illuminationNormalized"), len(mapped_fields), diagnostics["processing_time_ms"])
            return DetectionResponse(fields=mapped_fields, diagnostics=diagnostics)

    except HTTPException:
        raise
    except PdfLimitExceededError as e:
        raise HTTPException(status_code=413, detail={"code": e.code, "message": str(e)}) from e
    except InvalidPdfError as e:
        raise HTTPException(status_code=422, detail={"code": "INVALID_PDF", "message": str(e)}) from e
    except Exception:
        logger.exception("Unexpected error during unified detection")
        raise HTTPException(status_code=500, detail={"code": "INTERNAL_ERROR", "message": "Internal processing error"})

@router.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}
