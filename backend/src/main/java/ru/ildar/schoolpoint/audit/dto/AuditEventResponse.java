package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.audit.model.RiskLevel;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(description = "Audit event record")
public record AuditEventResponse(
    @Schema(description = "Internal primary key") Long id,
    @Schema(description = "Unique event identifier (UUID)") UUID eventId,
    @Schema(description = "Timestamp when the event occurred") Instant occurredAt,
    @Schema(description = "Event category") AuditEventCategory category,
    @Schema(description = "Specific event type") AuditEventType eventType,
    @Schema(description = "Outcome: SUCCESS or FAILURE") AuditResult result,
    @Schema(description = "Risk level of the event") RiskLevel riskLevel,
    @Schema(description = "User who performed the action") AuditActorDto actor,
    @Schema(description = "Type of actor (USER, SYSTEM, etc.)") ActorType actorType,
    @Schema(description = "Type of resource affected") ResourceType resourceType,
    @Schema(description = "Entity affected by the event") TargetDto target,
    @Schema(description = "Human-readable event name (e.g. 'Не удалось создать категорию предметов')") String eventDisplayName,
    @Schema(description = "Human-readable result (e.g. 'Успешно', 'Ошибка')") String resultDisplay,
    @Schema(description = "Human-readable initiator (e.g. 'admin', 'Система', 'Неавторизованный пользователь')") String actorDisplay,
    @Schema(description = "Human-readable display string for the affected entity (e.g. 'Пользователь: admin')") String targetDisplay,
    @Schema(description = "Human-readable error reason (e.g. 'Категория с таким названием уже существует')") String errorDescription,
    @Schema(description = "Additional event details (JSON object)") AuditDetails details,
    @Schema(description = "HTTP method (GET, POST, etc.)", nullable = true) String httpMethod,
    @Schema(description = "Request path (e.g. /api/v1/subject-types)", nullable = true) String requestPath,
    @Schema(description = "Correlation ID linking related events") String correlationId,
    @Schema(description = "Client IP address") String ipAddress,
    @Schema(description = "User-Agent header value") String userAgent,

    @Schema(description = "Short human-readable summary of what happened (e.g. 'Добавлено разрешение QUESTION_DELETE')") String summary,
    @Schema(description = "Full display name of the affected entity (e.g. 'Administrator', 'Иван Петров')") String entityDisplayName,
    @Schema(description = "Human-readable entity type (e.g. 'Пользователь', 'Роль', 'Учебная программа')") String entityDisplayType,
    @Schema(description = "Universal list of changes for UI rendering") List<ChangeEntry> changeSet
) {
}
