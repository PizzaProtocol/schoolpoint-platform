package ru.ildar.schoolpoint.media.application.event;

import java.time.Instant;
import java.util.UUID;

public record MediaAssetDeletedEvent(
    UUID jobId,
    Long mediaAssetId,
    String storageKey,
    String assetType,
    String reason,
    String comment,
    String initiatedBy,
    Instant completedAt
) {}
