package ru.ildar.schoolpoint.education.application.dto.admin;

import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

import java.time.Instant;
import java.util.UUID;

public record AdminDocumentDetailDto(
        UUID id,
        DocumentType type,
        String title,
        String fileName,
        Long mediaAssetId,
        Long exerciseId,
        Boolean isDeleted,
        Instant deletedAt,
        Long createdBy,
        Long updatedBy,
        Long attemptCount
) {
    public static AdminDocumentDetailDto fromPdf(PdfExerciseDocumentEntity d, long attemptCount) {
        var asset = d.getMediaAsset();
        DocumentType docType = d.isImage() ? DocumentType.IMAGE : DocumentType.PDF;
        return new AdminDocumentDetailDto(
                d.getId(),
                docType,
                d.getEffectiveTitle(),
                asset != null ? asset.getOriginalName() : null,
                asset != null ? asset.getId() : null,
                d.getExercise() != null ? d.getExercise().getId() : null,
                d.getIsDeleted(),
                d.getDeletedAt(),
                d.getCreatedBy(),
                d.getUpdatedBy(),
                attemptCount
        );
    }

    public static AdminDocumentDetailDto fromAudio(ExerciseAudioDocumentEntity d) {
        var asset = d.getMediaAsset();
        return new AdminDocumentDetailDto(
                d.getId(),
                DocumentType.AUDIO,
                d.getEffectiveTitle(),
                asset != null ? asset.getOriginalName() : null,
                asset != null ? asset.getId() : null,
                d.getExercise() != null ? d.getExercise().getId() : null,
                d.getIsDeleted(),
                d.getDeletedAt(),
                d.getCreatedBy(),
                d.getUpdatedBy(),
                null
        );
    }
}
