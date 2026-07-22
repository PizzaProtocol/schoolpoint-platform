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
import ru.ildar.schoolpoint.audit.service.ResourceTypeFormatter;

@Component
public class AuditEventMapper {

    private final ResourceTypeFormatter resourceTypeFormatter;
    private final AuditEventNameResolver eventNameResolver;

    public AuditEventMapper(ResourceTypeFormatter resourceTypeFormatter,
                            AuditEventNameResolver eventNameResolver) {
        this.resourceTypeFormatter = resourceTypeFormatter;
        this.eventNameResolver = eventNameResolver;
    }

    public AuditEventResponse toResponse(AuditEventEntity entity) {
        String targetType = entity.getTargetType() != null
            ? ResourceTypeConverter.fromValue(entity.getTargetType()).name()
            : null;

        TargetDto target = new TargetDto(
            targetType,
            entity.getTargetId(),
            entity.getTargetCode(),
            entity.getTargetName()
        );

        String targetDisplay = resourceTypeFormatter.format(
            entity.getResourceType(), target
        );

        String eventDisplayName = eventNameResolver.resolveDisplayName(entity.getEventType());
        String resultDisplay = AuditEventNameResolver.resolveResultDisplay(entity.getResult());
        String actorDisplay = resolveActorDisplay(entity);
        String errorDescription = resolveErrorDescription(entity);
        String httpMethod = resolveHttpMethod(entity);
        String requestPath = resolveRequestPath(entity);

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
            entity.getResourceType(),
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
            entity.getUserAgent()
        );
    }

    private static String resolveActorDisplay(AuditEventEntity entity) {
        if (entity.getActorType() == ActorType.SYSTEM) {
            return "Система";
        }
        if (entity.getActorType() == ActorType.UNAUTHORIZED) {
            return "Неавторизованный пользователь";
        }
        if (entity.getActorType() == ActorType.ANONYMOUS) {
            return "Гость";
        }
        if (entity.getActorId() != null) {
            if (entity.getActorDisplayName() != null && !entity.getActorDisplayName().isBlank()) {
                return entity.getActorDisplayName();
            }
            if (entity.getActorUsername() != null && !entity.getActorUsername().isBlank()) {
                return entity.getActorUsername();
            }
            return "Пользователь #" + entity.getActorId();
        }
        if (entity.getActorUsername() != null && !entity.getActorUsername().isBlank()) {
            if ("SYSTEM".equals(entity.getActorUsername())) {
                return "Система";
            }
            return entity.getActorUsername();
        }
        return "Неизвестно";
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
