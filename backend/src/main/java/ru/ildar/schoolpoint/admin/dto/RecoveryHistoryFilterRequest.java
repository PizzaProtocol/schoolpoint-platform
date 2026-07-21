package ru.ildar.schoolpoint.admin.dto;

import java.time.Instant;
import java.util.List;

public record RecoveryHistoryFilterRequest(
        List<String> eventTypes,
        Long actorId,
        String search,
        Instant from,
        Instant to,
        int page,
        int size
) {
    public RecoveryHistoryFilterRequest {
        if (page < 0) page = 0;
        if (size <= 0 || size > 100) size = 20;
    }
}
