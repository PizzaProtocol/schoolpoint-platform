package ru.ildar.schoolpoint.media.application.dto;

import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;

import java.time.Instant;
import java.util.UUID;

public record MediaAssetDeletionJobResponse(
        UUID jobId,
        Long mediaAssetId,
        String storageKey,
        String status,
        String reason,
        String comment,
        String initiatedBy,
        int retryCount,
        int maxRetries,
        Instant nextRetryAt,
        String errorMessage,
        Instant createdAt,
        Instant completedAt
) {
    public static MediaAssetDeletionJobResponse fromEntity(MediaAssetDeletionJobEntity entity) {
        return new MediaAssetDeletionJobResponse(
                entity.getId(),
                entity.getMediaAssetId(),
                entity.getStorageKey(),
                entity.getStatus() != null ? entity.getStatus().name() : null,
                entity.getReason(),
                entity.getComment(),
                entity.getInitiatedBy(),
                entity.getRetryCount() != null ? entity.getRetryCount() : 0,
                entity.getMaxRetries() != null ? entity.getMaxRetries() : 3,
                entity.getNextRetryAt(),
                entity.getErrorMessage(),
                entity.getCreatedAt(),
                entity.getCompletedAt()
        );
    }
}
