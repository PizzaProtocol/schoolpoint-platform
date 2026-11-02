package ru.ildar.schoolpoint.education.application.dto.admin;

import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;

import java.time.Instant;
import java.util.UUID;

public record AdminDocumentListItemDto(
        UUID id,
        DocumentType type,
        String title,
        String fileName,
        Long mediaAssetId,
        Long exerciseId,
        Boolean isDeleted,
        Instant createdAt,
        Long attemptCount
) {
    public static AdminDocumentListItemDto fromPdf(PdfExerciseDocumentEntity d, Long attemptCount) {
        var asset = d.getMediaAsset();
        DocumentType docType = d.isImage() ? DocumentType.IMAGE : DocumentType.PDF;
        return new AdminDocumentListItemDto(
                d.getId(),
                docType,
                d.getEffectiveTitle(),
                asset != null ? asset.getOriginalName() : null,
                asset != null ? asset.getId() : null,
                d.getExercise() != null ? d.getExercise().getId() : null,
                d.getIsDeleted(),
                d.getCreatedAt(),
                attemptCount
        );
    }

    public static AdminDocumentListItemDto fromAudio(ExerciseAudioDocumentEntity d) {
        var asset = d.getMediaAsset();
        return new AdminDocumentListItemDto(
                d.getId(),
                DocumentType.AUDIO,
                d.getEffectiveTitle(),
                asset != null ? asset.getOriginalName() : null,
                asset != null ? asset.getId() : null,
                d.getExercise() != null ? d.getExercise().getId() : null,
                d.getIsDeleted(),
                d.getCreatedAt(),
                null // У аудиопопыток нет
        );
    }
}
