package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Pure server-side validation/codec for per-page PDF geometry (E1.2).
 * Geometry is client-provided metadata describing original source PDF pages:
 * unrotated CropBox dimensions/origin and /Rotate in {0,90,180,270}.
 */
public final class PdfPageGeometryValidator {

    private PdfPageGeometryValidator() {
    }

    public static final double MAX_PAGE_DIMENSION_PT = 20_000.0;
    public static final double MAX_ABS_CROP_ORIGIN_PT = 100_000.0;
    private static final Set<Integer> ALLOWED_ROTATIONS = Set.of(0, 90, 180, 270);

    private static final ObjectMapper MAPPER = new ObjectMapper();

    /** Parse optional JSON string and validate it against the document page count/source type. */
    public static List<PdfPageGeometryDto> parseAndValidate(String json, int pageCount, boolean isImage) {
        if (json == null || json.isBlank()) {
            return null;
        }
        List<PdfPageGeometryDto> geometry;
        try {
            geometry = MAPPER.readValue(json, new TypeReference<List<PdfPageGeometryDto>>() {});
        } catch (Exception e) {
            throw new BusinessException("pageGeometry is not valid JSON: " + e.getMessage());
        }
        validate(geometry, pageCount, isImage);
        return geometry;
    }

    /** Parse stored JSON without mutating/validating pageCount (used for DTO mapping). */
    public static List<PdfPageGeometryDto> fromJsonOrNull(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return MAPPER.readValue(json, new TypeReference<List<PdfPageGeometryDto>>() {});
        } catch (Exception e) {
            throw new BusinessException("Stored pageGeometry is not valid JSON: " + e.getMessage());
        }
    }

    public static String toJson(List<PdfPageGeometryDto> geometry) {
        if (geometry == null) {
            return null;
        }
        if (geometry.isEmpty()) {
            throw new BusinessException("pageGeometry must not be empty when provided");
        }
        try {
            return MAPPER.writeValueAsString(geometry);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Failed to serialize pageGeometry: " + e.getMessage());
        }
    }

    public static void validate(List<PdfPageGeometryDto> geometry, int pageCount, boolean isImage) {
        if (geometry == null) {
            return;
        }
        if (isImage) {
            if (!geometry.isEmpty()) {
                throw new BusinessException("IMAGE documents do not have PDF page geometry");
            }
            return;
        }
        if (geometry.isEmpty()) {
            throw new BusinessException("pageGeometry must not be empty when provided");
        }
        if (pageCount <= 0) {
            throw new BusinessException("pageCount must be positive when pageGeometry is provided, got " + pageCount);
        }

        Set<Integer> seenPages = new HashSet<>();
        for (int i = 0; i < geometry.size(); i++) {
            PdfPageGeometryDto g = geometry.get(i);
            String subject = "pageGeometry[" + i + "]";
            if (g == null) {
                throw new BusinessException(subject + " must not be null");
            }
            if (g.pageIndex() < 0 || g.pageIndex() >= pageCount) {
                throw new BusinessException(
                        subject + " pageIndex must be in [0, " + (pageCount - 1) + "], got " + g.pageIndex());
            }
            if (!seenPages.add(g.pageIndex())) {
                throw new BusinessException(subject + " duplicate pageIndex " + g.pageIndex());
            }
            validatePositiveDimension(subject + " widthPt", g.widthPt());
            validatePositiveDimension(subject + " heightPt", g.heightPt());
            validatePositiveDimension(subject + " cropBoxWidth", g.cropBoxWidth());
            validatePositiveDimension(subject + " cropBoxHeight", g.cropBoxHeight());
            if (!Double.isFinite(g.cropBoxX()) || Math.abs(g.cropBoxX()) > MAX_ABS_CROP_ORIGIN_PT) {
                throw new BusinessException(subject + " cropBoxX must be finite and within ±"
                        + MAX_ABS_CROP_ORIGIN_PT + ", got " + g.cropBoxX());
            }
            if (!Double.isFinite(g.cropBoxY()) || Math.abs(g.cropBoxY()) > MAX_ABS_CROP_ORIGIN_PT) {
                throw new BusinessException(subject + " cropBoxY must be finite and within ±"
                        + MAX_ABS_CROP_ORIGIN_PT + ", got " + g.cropBoxY());
            }
            if (!ALLOWED_ROTATIONS.contains(g.rotation())) {
                throw new BusinessException(subject + " rotation must be one of " + ALLOWED_ROTATIONS
                        + ", got " + g.rotation());
            }
        }
    }

    private static void validatePositiveDimension(String name, double value) {
        if (!Double.isFinite(value) || value <= 0) {
            throw new BusinessException(name + " must be a positive finite number, got " + value);
        }
        if (value > MAX_PAGE_DIMENSION_PT) {
            throw new BusinessException(name + " must be <= " + MAX_PAGE_DIMENSION_PT + ", got " + value);
        }
    }
}
