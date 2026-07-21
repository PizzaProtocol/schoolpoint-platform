package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.audit.model.RiskLevel;

import java.time.Instant;

/**
 * Search/filter request for the audit event query API.
 *
 * <p>All fields are optional — filters are combined with AND logic.
 * Pagination is handled via Spring's {@code Pageable} and is not
 * part of this DTO.
 */
@Schema(description = "Audit event search/filter request")
public record AuditSearchRequest(
    @Schema(description = "Filter by event category") AuditEventCategory category,
    @Schema(description = "Filter by specific event type") AuditEventType eventType,
    @Schema(description = "Filter by result (SUCCESS, FAILURE)") AuditResult result,
    @Schema(description = "Filter by risk level (LOW, MEDIUM, HIGH, CRITICAL)") RiskLevel riskLevel,
    @Schema(description = "Filter by actor user ID") Long actorId,
    @Schema(description = "Filter by actor type (USER, SYSTEM, etc.)") ActorType actorType,
    @Schema(description = "Filter by resource type") ResourceType resourceType,
    @Schema(description = "Free-text search across username, target, correlationId, userAgent") @Size(max = 200) String search,
    @Schema(description = "Start of date range (inclusive)") Instant dateFrom,
    @Schema(description = "End of date range (inclusive)") Instant dateTo,
    @Schema(description = "Filter by target entity type (e.g. USER, ROLE, SUBJECT)") String targetType,
    @Schema(description = "Filter by target entity ID") String targetId,
    @Schema(description = "Filter by error reason (search in ErrorAuditDetails.reason)") @Size(max = 200) String errorDescription,
    @Schema(description = "Filter by correlation ID") String correlationId,
    @Schema(description = "Filter by internal event ID (primary key)") Long eventId
) {
}
