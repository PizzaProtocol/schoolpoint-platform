package ru.ildar.schoolpoint.approval.event;

import java.time.Instant;
import java.util.UUID;

public record ApprovalApprovedEvent(
        UUID eventId,
        Instant occurredAt,
        Long requestId,
        String resourceType,
        Long approvedBy
) {

    public ApprovalApprovedEvent(Long requestId, String resourceType, Long approvedBy) {
        this(UUID.randomUUID(), Instant.now(), requestId, resourceType, approvedBy);
    }
}
