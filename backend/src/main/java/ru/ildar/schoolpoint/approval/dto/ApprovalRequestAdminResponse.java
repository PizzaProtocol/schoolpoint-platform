package ru.ildar.schoolpoint.approval.dto;

import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.enums.Operation;

import java.time.Instant;

public record ApprovalRequestAdminResponse(
        Long id,
        String resourceType,
        Operation operation,
        ApprovalStatus status,
        String title,
        String description,
        String payload,
        Long targetResourceId,
        Long createdBy,
        Long assignedTo,
        Long approvedBy,
        Instant approvedAt,
        Instant implementedAt,
        Instant cancelledAt,
        Long cancelledBy,
        int executionAttempts,
        String lastError,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {
}
