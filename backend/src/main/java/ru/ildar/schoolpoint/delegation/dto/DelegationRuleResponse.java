package ru.ildar.schoolpoint.delegation.dto;

import java.time.Instant;

/**
 * Response DTO for delegation rules. Entity objects must never be exposed
 * beyond the service layer to prevent lazy-loading issues and domain model leakage.
 */
public record DelegationRuleResponse(
    Long id,
    String roleCode,
    Long permissionId,
    String permissionCode,
    String permissionName,
    Instant createdAt
) {
}
