from __future__ import annotations

import hashlib
import logging
import time
from typing import Any

import fitz
from fastapi import APIRouter, File, HTTPException, UploadFile

from app.exceptions import InvalidPdfError, PdfLimitExceededError
from app.services.async_runner import DetectionTimeoutError, run_blocking_with_timeout
from app.services.pdf_renderer import validate_pdf_limits
from app.schemas.detection import DetectionResponse
from app.services.detector_service import DetectorService

router = APIRouter(prefix="/api/pdf", tags=["pdf"])

_detector_service = DetectorService()

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
DETECTION_TIMEOUT_MS = 30000


def apply_geometric_clipping(fields: list[dict[str, Any]], pdf_bytes: bytes) -> list[dict[str, Any]]:
    """Отсекает наезжающий текст для HEURISTIC полей; detector поля сужает внутрь.

    DetectorService уже валидирует геометрию, clearance, isolation и profile
    (CSS_BORDER/UNDERSCORE/DOTTED/OPENCV).  Полноценный геометрический clipping,
    который уменьшает detector rect с 60pt → 16pt или удаляет его (final_w <=5),
    не является улучшением, а уничтожает валидный candidate — поэтому для
    detector полей clipping не применяется, но всегда применяется небольшой
    горизонтальный отступ внутрь (padding_pt), чтобы рамки не задевали края
    соседних букв. Вертикаль (y/height) — физическая базовая линия, не трогаем.
    """
    import fitz
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        return _apply_geometric_clipping_with_doc(fields, doc)
    finally:
        doc.close()


def _apply_geometric_clipping_with_doc(fields: list[dict[str, Any]], doc: Any) -> list[dict[str, Any]]:
    import fitz
    clipped_fields: list[dict[str, Any]] = []

    for field in fields:
        page_num = field.get("page", 0)
        if page_num >= len(doc):
            clipped_fields.append(field)
            continue

        # Detector fields (OPENCV/CSS_BORDER, UNDERSCORE, DOTTED, VECTOR,
        # TEXT_CONTEXT, OCR) не должны уничтожаться clipping'ом.  HEURISTIC —
        # единственный source, для которого clipping имеет смысл.
        # Для линейных полей (HORIZONTAL_LINE / INLINE_BLANK / STANDALONE)
        # координата y — физическая константа (baseline печатной линии).
        # Её категорически нельзя сдвигать по вертикали из-за коллизий с
        # текстом — нижний паддинг шрифта даёт ложное пересечение bbox'ов,
        # а сдвиг y отрывает поле от линии и оно "парит" (3,6 vs 4,5).
        # Разрешено только горизонтальное клиппирование (x/width).
        source = field.get("source")
        is_detector = source in ("OPENCV", "UNDERSCORE", "DOTTED", "VECTOR", "TEXT_CONTEXT", "OCR", "CHECKBOX")
        # Phase 8: CHECKBOX must never be clipped — preserve original geometry
        candidateType = field.get("candidateType") or field.get("type")
        if candidateType == "CHECKBOX" or source == "CHECKBOX":
            clipped_fields.append(field)
            continue
        # Явное определение линейных полей по ТЗ: HORIZONTAL_LINE / INLINE_BLANK / STANDALONE.
        # В API DTO поле приходит как source/type, в кандидатах — как candidateType.
        # Все текущие детекторные источники — линейные бланки, поэтому считаем их line.
        is_line_field = (
            candidateType in ("HORIZONTAL_LINE", "INLINE_BLANK", "STANDALONE")
            or source in ("OPENCV", "UNDERSCORE", "DOTTED", "VECTOR", "TEXT_CONTEXT", "OCR")
            or candidateType in ("TEXT_BLANK", "DOTTED_BLANK", "VECTOR_LINE")
        )
        rect = field["rect"]
        orig_x, orig_w = rect["x"], rect["width"]
        orig_y, orig_h = rect["y"], rect["height"]
        orig_bx0, orig_bx1 = orig_x, orig_x + orig_w

        page = doc[page_num]
        page_dict = page.get_text("rawdict")

        solid_bboxes: list[list[float]] = []
        for block in page_dict.get("blocks", []):
            if block.get("type", -1) != 0:
                continue
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    for char in span.get("chars", []):
                        c = char.get("c", "")
                        if c.strip() and c not in ("_", "."):
                            solid_bboxes.append(char["bbox"])

        bx0, by0 = rect["x"], rect["y"]
        bx1, by1 = bx0 + rect["width"], by0 + rect["height"]
        field_h = by1 - by0
        is_heuristic = source == "HEURISTIC"

        for sx0, sy0, sx1, sy1 in solid_bboxes:
            y_overlap = min(by1, sy1) - max(by0, sy0)
            char_h = sy1 - sy0

            if y_overlap > 0 and char_h > 0 and field_h > 0:
                if (y_overlap / char_h) > 0.4 or (y_overlap / field_h) > 0.4:
                    if min(bx1, sx1) - max(bx0, sx0) > 0:
                        char_center = (sx0 + sx1) / 2
                        field_center = (bx0 + bx1) / 2

                        if char_center < field_center:
                            if not is_heuristic or sx1 <= bx0 + 30:
                                bx0 = max(bx0, sx1)
                        else:
                            max_allowed_bx1 = sx0
                            if is_heuristic:
                                min_w = 50.0
                                if max_allowed_bx1 - bx0 < min_w:
                                    max_allowed_bx1 = bx0 + min_w
                                    if max_allowed_bx1 > page.rect.width - 10:
                                        max_allowed_bx1 = page.rect.width - 10
                            bx1 = min(bx1, max_allowed_bx1)

        final_w = bx1 - bx0
        min_threshold = 10.0 if is_heuristic else 5.0
        left_ctx = field.get("left_context", "")

        if is_detector:
            # Anti-glyph padding: сырая геометрия детектора часто прилегает
            # вплотную к соседним буквам (don't, go, introductions, ...).
            # Сужаем линейные поля по горизонтали внутрь на padding_pt
            # с каждой стороны. Вертикаль (y/height) — физическая базовая
            # линия текста, её категорически нельзя сдвигать.
            if is_line_field:
                padding_pt = 1.5
                new_x = orig_x + padding_pt
                new_w = orig_w - (2 * padding_pt)
                if new_w > min_threshold:  # 5.0 для детекторных полей
                    field["rect"]["x"] = round(new_x, 2)
                    field["rect"]["width"] = round(new_w, 2)
                # ЖЕСТКИЙ БЛОК: y/height остаются оригинальными
                field["rect"]["y"] = orig_y
                field["rect"]["height"] = orig_h
            clipped_fields.append(field)
            continue
        else:
            # HEURISTIC — не линейное поле, полный клиппинг допустим
            if final_w > min_threshold:
                clipped_x, clipped_w = bx0, final_w
                # HEURISTIC не является линейным бланком, но сейчас y-клиппинг
                # не применяется — оставляем y как есть, чтобы не ломать поведение
                field["rect"]["x"] = round(clipped_x, 2)
                field["rect"]["width"] = round(clipped_w, 2)
                clipped_fields.append(field)
            else:
                logger.debug("Clipped field page=%d ctx=%r width too small: %.1f", page_num, left_ctx, final_w)

    return clipped_fields


def detect_anchor_fields(pdf_bytes: bytes) -> list[dict[str, Any]]:
    """Ищет номера вопросов (1.-40., (1).-(40)., (1)-(40)) через search_for и ставит поле справа."""
    import fitz
    import hashlib

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        return _detect_anchor_fields_with_doc(doc)
    finally:
        doc.close()


def _detect_anchor_fields_with_doc(doc: Any) -> list[dict[str, Any]]:
    fields: list[dict[str, Any]] = []

    for page_num in range(len(doc)):
        page = doc[page_num]

        queries = [f"{i}." for i in range(1, 41)] + [f"({i})." for i in range(1, 41)] + [f"({i})" for i in range(1, 41)]

        seen_coords: set[tuple[float, float]] = set()

        for q in queries:
            rects = page.search_for(q)
            for r in rects:
                coord_key = (round(r.x0, 1), round(r.y0, 1))
                if coord_key in seen_coords:
                    continue
                seen_coords.add(coord_key)

                x0 = r.x1 + 10
                y0 = r.y0 - 2
                y1 = r.y1 + 2

                width = 150.0
                if x0 + width > page.rect.width - 20:
                    width = page.rect.width - x0 - 20

                if width < 20:
                    continue

                uid = hashlib.md5(f"anc_{page_num}_{x0}_{y0}".encode()).hexdigest()[:10]
                fields.append({
                    "id": f"field_{uid}",
                    "page": page_num,
                    "type": "TEXT_BLANK",
                    "source": "HEURISTIC",
                    "rect": {
                        "x": round(x0, 2),
                        "y": round(y0, 2),
                        "width": round(width, 2),
                        "height": round(max(y1 - y0, 14.0), 2),
                    },
                    "confidence": 1.0,
                    "text": "",
                    "length": 0,
                    "left_context": q,
                    "right_context": "",
                })

    return fields


@router.post("/detect-fields", response_model=DetectionResponse)
async def detect_fields(file: UploadFile = File(...)) -> DetectionResponse:
    """Detect blank input fields in a PDF document.

    Accepts a multipart/form-data PDF upload and returns detected fields
    from both OpenCV (visual line detection) and text-layer (underscore detection)
    pipelines, compatible with the SchoolPoint PdfFormFillLayer frontend component.

    Returns 415 if content-type is not application/pdf.
    Returns 413 if file exceeds size limit.
    Returns 422 for empty file or unparseable PDF.
    Returns 500 for unexpected internal errors.
    """
    if file.content_type not in (None, "application/pdf"):
        raise HTTPException(
            status_code=415,
            detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": "Expected application/pdf"},
        )

    chunks: list[bytes] = []
    total = 0

    while chunk := await file.read(1024 * 1024):
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail={
                    "code": "FILE_TOO_LARGE",
                    "message": f"File exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit",
                },
            )
        chunks.append(chunk)

    pdf_bytes = b"".join(chunks)

    if len(pdf_bytes) == 0:
        raise HTTPException(
            status_code=422,
            detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty"},
        )

    try:
        t0 = time.monotonic()
        validate_pdf_limits(pdf_bytes)

        # Full pipeline: OpenCV + Dotted + Underscore + cross-detector dedup
        # Anchor heuristic is disabled by default — a question number alone
        # does not prove that an answer area exists.  It can be enabled
        # via the query parameter ?enable_anchors=true for experimental use.
        all_fields, dedup_diagnostics = await run_blocking_with_timeout(
            _detector_service.detect_all,
            pdf_bytes,
            timeout_ms=DETECTION_TIMEOUT_MS,
        )
        raw_lines = dedup_diagnostics.pop("_raw_lines", []) if isinstance(dedup_diagnostics, dict) else []

        # Geometric clipping: trim fields that overlap with text characters
        final_fields = apply_geometric_clipping(all_fields, pdf_bytes)

        # --- Clean Slate Geometry Override ---
        STANDARD_INPUT_HEIGHT = 15.0
        for _field in final_fields:
            _rect = _field.get("rect") if isinstance(_field, dict) else None
            if isinstance(_rect, dict):
                _ct = _field.get("candidateType") or _field.get("type")
                _src = _field.get("source", "")
                # Phase 8: CHECKBOX height must NOT be forced to 15pt
                if _src == "CHECKBOX" or _ct == "CHECKBOX":
                    continue
                _is_line = (
                    _ct in ("HORIZONTAL_LINE", "INLINE_BLANK", "STANDALONE")
                    or _src in ("OPENCV", "UNDERSCORE", "DOTTED", "VECTOR", "TEXT_CONTEXT", "OCR")
                    or _ct in ("TEXT_BLANK", "DOTTED_BLANK", "VECTOR_LINE")
                )
                if _is_line:
                    # 1. Жестко фиксируем высоту для ВСЕХ линий
                    _rect["height"] = STANDARD_INPUT_HEIGHT
                    # 2. КАТЕГОРИЧЕСКИЙ ЗАПРЕТ на изменение Y — чистая базовая линия

        underscore_count = sum(1 for f in all_fields if f.get("source") == "UNDERSCORE")
        opencv_count = sum(1 for f in all_fields if f.get("source") == "OPENCV")
        dotted_count = sum(1 for f in all_fields if f.get("source") == "DOTTED")
        ocr_count = sum(1 for f in all_fields if f.get("source") == "OCR")
        vector_count = sum(1 for f in all_fields if f.get("source") == "VECTOR")
        text_context_count = sum(1 for f in all_fields if f.get("source") == "TEXT_CONTEXT")
        checkbox_count = sum(1 for f in all_fields if f.get("source") == "CHECKBOX" or f.get("type") == "CHECKBOX")

        # Build reason breakdown from dedup removals
        reason_counts: dict[str, int] = {}
        for removal in dedup_diagnostics.get("dedup_removals", []):
            reason = removal.get("reason", "UNKNOWN")
            reason_counts[reason] = reason_counts.get(reason, 0) + 1

        diagnostics = {
            "total_candidates": len(final_fields),
            "underscore_candidates": underscore_count,
            "opencv_candidates": opencv_count,
            "dotted_candidates": dotted_count,
            "ocr_candidates": ocr_count,
            "vector_candidates": vector_count,
            "text_context_candidates": text_context_count,
            "checkbox_candidates": checkbox_count,
            "checkbox_fields": checkbox_count,
            "anchor_candidates": 0,
            "anchor_heuristic_applied": False,
            "text_fields": len(final_fields) - checkbox_count,
            "candidates": [],
            "reason_counts": reason_counts,
            "processing_time_ms": round((time.monotonic() - t0) * 1000, 2),
            **dedup_diagnostics,
        }
    except DetectionTimeoutError:
        logger.warning("Legacy PDF detection timeout after %dms", DETECTION_TIMEOUT_MS)
        raise HTTPException(
            status_code=504,
            detail={"code": "DETECTION_TIMEOUT", "message": f"Detection exceeded {DETECTION_TIMEOUT_MS}ms"},
        )
    except PdfLimitExceededError as e:
        raise HTTPException(
            status_code=413,
            detail={"code": e.code, "message": str(e)},
        ) from e
    except InvalidPdfError as e:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_PDF", "message": str(e)},
        ) from e
    except Exception:
        logger.exception("Unexpected error during PDF detection")
        raise HTTPException(
            status_code=500,
            detail={"code": "INTERNAL_ERROR", "message": "Internal processing error"},
        )

    return DetectionResponse(fields=final_fields, diagnostics=diagnostics, lines=raw_lines)


@router.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}
