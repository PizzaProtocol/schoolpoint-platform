package ru.ildar.schoolpoint.media.application.service;

import java.time.Instant;
import java.util.UUID;

public record TombstoneInfo(
        UUID jobId,
        Long mediaAssetId,
        String storageKey,
        String reason,
        String comment,
        String initiatedBy,
        Instant completedAt
) {}
