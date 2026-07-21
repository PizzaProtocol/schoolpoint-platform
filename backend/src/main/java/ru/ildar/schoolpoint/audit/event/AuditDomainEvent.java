package ru.ildar.schoolpoint.audit.event;

import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.service.AuditCommand;

import java.util.List;

/**
 * Доменное событие аудита.
 *
 * <p>Создаётся в {@link ru.ildar.schoolpoint.audit.dsl.AuditEventComposer}
 * на основе данных из {@link ru.ildar.schoolpoint.audit.dsl.AuditDsl}
 * после вычисления diff и snapshot.
 *
 * <p>Публикуется через {@code ApplicationEventPublisher}
 * и обрабатывается в {@link ru.ildar.schoolpoint.audit.service.AuditEventListener},
 * который сохраняет запись в журнал аудита ({@code audit_events}).
 *
 * <p>Бизнес-сервисы не создают {@code AuditDomainEvent} напрямую.
 * Вместо этого они используют декларативный DSL:
 * <pre>{@code
 * audit.record()
 *     .created(subject)
 *     .by(user)
 *     .commit();
 * }</pre>
 *
 * <p>Полностью неизменяем: коллекция {@code actorRoles} защищена копированием.
 */
public record AuditDomainEvent(
    AuditEventType eventType,
    String resourceType,
    String resourceId,
    String resourceName,
    AuditDetails details,
    AuditResult result,
    Long actorId,
    String actorUsername,
    String actorDisplayName,
    List<String> actorRoles
) {

    public AuditDomainEvent {
        if (actorRoles != null) {
            actorRoles = List.copyOf(actorRoles);
        }
    }

    /**
     * Создаёт доменное событие из бизнес-команды.
     *
     * <p>Используется в {@link ru.ildar.schoolpoint.audit.service.AuditServiceImpl}
     * для преобразования {@link AuditCommand} в {@code AuditDomainEvent}
     * перед публикацией или сохранением.
     *
     * @param command бизнес-команда аудита
     * @param result  результат выполнения операции
     * @return доменное событие аудита
     */
    public static AuditDomainEvent from(AuditCommand command, AuditResult result) {
        return new AuditDomainEvent(
            command.eventType(),
            command.targetType(),
            command.targetId(),
            command.targetName(),
            command.details(),
            result,
            command.actorId(),
            command.actorUsername(),
            command.actorDisplayName(),
            command.actorRoles()
        );
    }
}
