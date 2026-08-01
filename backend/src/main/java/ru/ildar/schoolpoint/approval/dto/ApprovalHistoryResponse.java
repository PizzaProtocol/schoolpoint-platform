package ru.ildar.schoolpoint.approval.dto;

import ru.ildar.schoolpoint.approval.enums.ApprovalHistoryEvent;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;

import java.time.Instant;

public record ApprovalHistoryResponse(
        Long id,
        ApprovalHistoryEvent event,
        ApprovalStatus oldStatus,
        ApprovalStatus newStatus,
        Long performedBy,
        String comment,
        Instant createdAt
) {
}
