package ru.ildar.schoolpoint.audit.dto;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ErrorAuditDetails;
import ru.ildar.schoolpoint.audit.model.ResourceTypeConverter;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.audit.service.AuditEventNameResolver;
import ru.ildar.schoolpoint.audit.service.ChangeSetBuilder;
import ru.ildar.schoolpoint.audit.service.ResourceTypeFormatter;

import java.util.List;

@Component
public class AuditEventMapper {

    private final ResourceTypeFormatter resourceTypeFormatter;
    private final AuditEventNameResolver eventNameResolver;
    private final ChangeSetBuilder changeSetBuilder;

    public AuditEventMapper(ResourceTypeFormatter resourceTypeFormatter,
                            AuditEventNameResolver eventNameResolver,
                            ChangeSetBuilder changeSetBuilder) {
        this.resourceTypeFormatter = resourceTypeFormatter;
        this.eventNameResolver = eventNameResolver;
        this.changeSetBuilder = changeSetBuilder;
    }

    public AuditEventResponse toResponse(AuditEventEntity entity) {
        // Derive canonical resource type from targetType (string) to keep
        // historical events consistent when entity.getResourceType() is stale.
        ru.ildar.schoolpoint.audit.model.ResourceType derivedResourceType =
            entity.getTargetType() != null
                ? ResourceTypeConverter.fromValue(entity.getTargetType())
                : entity.getResourceType();

        String targetType = derivedResourceType != null
            ? derivedResourceType.name()
            : (entity.getTargetType() != null ? ResourceTypeConverter.fromValue(entity.getTargetType()).name() : null);

        TargetDto target = new TargetDto(
            targetType,
            entity.getTargetId(),
            entity.getTargetCode(),
            entity.getTargetName()
        );

        String targetDisplay = resourceTypeFormatter.format(
            derivedResourceType, target
        );

        String eventDisplayName = eventNameResolver.resolveDisplayName(entity.getEventType());
        String resultDisplay = eventNameResolver.resolveResultDisplay(entity.getResult());
        String actorDisplay = resolveActorDisplay(entity);
        String errorDescription = resolveErrorDescription(entity);
        String httpMethod = resolveHttpMethod(entity);
        String requestPath = resolveRequestPath(entity);

        String summary = eventNameResolver.resolveSummary(
            entity.getEventType(), entity.getDetails(),
            entity.getTargetName(), entity.getTargetCode()
        );

        String entityDisplayName = resourceTypeFormatter.resolveEntityDisplayName(
            derivedResourceType, target
        );

        String entityDisplayType = resourceTypeFormatter.resolveEntityDisplayType(
            derivedResourceType
        );

        List<ChangeEntry> changeSet = changeSetBuilder.build(entity.getDetails());

        return new AuditEventResponse(
            entity.getId(),
            entity.getEventId(),
            entity.getOccurredAt(),
            entity.getCategory(),
            entity.getEventType(),
            entity.getResult(),
            entity.getRiskLevel(),
            new AuditActorDto(entity.getActorId(), entity.getActorUsername(),
                entity.getActorDisplayName(), entity.getActorRoles()),
            entity.getActorType(),
            derivedResourceType,
            target,
            eventDisplayName,
            resultDisplay,
            actorDisplay,
            targetDisplay,
            errorDescription,
            entity.getDetails(),
            httpMethod,
            requestPath,
            entity.getCorrelationId(),
            entity.getIpAddress(),
            entity.getUserAgent(),

            summary,
            entityDisplayName,
            entityDisplayType,
            changeSet
        );
    }

    private static String resolveActorDisplay(AuditEventEntity entity) {
        if (entity.getActorDisplayName() != null && !entity.getActorDisplayName().isBlank()) {
            return entity.getActorDisplayName();
        }
        if (entity.getActorUsername() != null && !entity.getActorUsername().isBlank()) {
            return entity.getActorUsername();
        }
        return null;
    }

    private static String resolveHttpMethod(AuditEventEntity entity) {
        if (entity.getDetails() instanceof ErrorAuditDetails err) {
            return err.httpMethod();
        }
        return null;
    }

    private static String resolveRequestPath(AuditEventEntity entity) {
        if (entity.getDetails() instanceof ErrorAuditDetails err) {
            return err.requestPath();
        }
        return null;
    }

    private static String resolveErrorDescription(AuditEventEntity entity) {
        if (entity.getResult() != AuditResult.FAILURE) return null;

        AuditDetails details = entity.getDetails();

        if (details instanceof ErrorAuditDetails errorDetails) {
            String reason = errorDetails.reason();
            if (reason != null && !reason.isBlank()) {
                return reason;
            }
            String exceptionType = errorDetails.exceptionType();
            if (exceptionType != null && !exceptionType.isBlank()) {
                return exceptionType;
            }
        }

        if (details instanceof StringAuditDetails stringDetails) {
            String message = stringDetails.message();
            if (message != null && !message.isBlank()) {
                return message;
            }
        }

        return "Внутренняя ошибка сервера";
    }
}
