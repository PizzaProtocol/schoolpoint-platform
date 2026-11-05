package ru.ildar.schoolpoint.media.application.service;

import java.time.Instant;
import java.util.UUID;

public record FinalizationResult(
    UUID jobId,
    Long mediaAssetId,
    String storageKey,
    Instant completedAt
) {}
