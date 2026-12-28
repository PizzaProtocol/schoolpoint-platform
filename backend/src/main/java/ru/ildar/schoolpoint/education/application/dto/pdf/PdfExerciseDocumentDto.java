package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.List;
import java.util.UUID;

/**
 * Immutable DTO describing a PDF exercise document and its fields.
 * The binary file itself is referenced via {@code mediaAssetId} (MediaAsset subsystem).
 * {@code sourcePageIndices} lists the original PDF pages included in this exercise
 * (0-based). {@code null} or empty means "all pages" (backward-compatible).
 * Field/annotation {@code pageIndex} is the canonical 0-based source PDF page index
 * (must be included in the effective source page indices). {@code pageGeometry} stores
 * optional per-source-page CropBox/dimensions/rotation; {@code null} on legacy rows.
 * {@code title} is the user-visible display name (source of truth), never the
 * physical {@code MediaAsset.originalName}. Fallback to originalName only for
 * legacy NULL values.
 * Phase 9 M1: {@code sourceType} is {@code PDF} or {@code IMAGE}; for IMAGE
 * {@code pageCount} is 1 and {@code imageWidth}/{@code imageHeight} carry the
 * original image pixels (field rects are stored in those coordinates); {@code pageGeometry}
 * is always {@code null} for IMAGE documents.
 */
import java.time.Instant;

public record PdfExerciseDocumentDto(
        UUID id,
        Long version,
        Long exerciseId,
        Long mediaAssetId,
        boolean isDeleted,
        String deletionReason,
        String deletionExplanation,
        Long deletedBy,
        Instant deletedAt,
        boolean binaryAvailable,
        int pageCount,
        List<Integer> sourcePageIndices,
        List<PdfExerciseFieldDto> fields,
        List<PdfExerciseAnnotationDto> annotations,
        UUID questionId,
        String title,
        String sourceType,
        Integer imageWidth,
        Integer imageHeight,
        List<PdfPageGeometryDto> pageGeometry
) {
    public PdfExerciseDocumentDto(
            UUID id,
            Long version,
            Long exerciseId,
            Long mediaAssetId,
            boolean isDeleted,
            String deletionReason,
            String deletionExplanation,
            Long deletedBy,
            Instant deletedAt,
            boolean binaryAvailable,
            int pageCount,
            List<Integer> sourcePageIndices,
            List<PdfExerciseFieldDto> fields,
            List<PdfExerciseAnnotationDto> annotations,
            UUID questionId,
            String title,
            String sourceType,
            Integer imageWidth,
            Integer imageHeight) {
        this(id, version, exerciseId, mediaAssetId, isDeleted, deletionReason, deletionExplanation,
                deletedBy, deletedAt, binaryAvailable, pageCount, sourcePageIndices, fields, annotations,
                questionId, title, sourceType, imageWidth, imageHeight, null);
    }

    public PdfExerciseDocumentDto withVersion(Long newVersion) {
        return new PdfExerciseDocumentDto(
                id, newVersion, exerciseId, mediaAssetId, isDeleted, deletionReason, deletionExplanation,
                deletedBy, deletedAt, binaryAvailable, pageCount, sourcePageIndices, fields, annotations,
                questionId, title, sourceType, imageWidth, imageHeight, pageGeometry);
    }
}