package ru.ildar.schoolpoint.admin.dto;

import java.time.Instant;

public record RecoveryHistoryItemResponse(
        Long id,
        String eventType,
        String result,
        Long actorId,
        String actorUsername,
        String targetType,
        String targetId,
        String targetName,
        Object details,
        String correlationId,
        Instant occurredAt
) {
}
