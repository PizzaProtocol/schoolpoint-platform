package ru.ildar.schoolpoint.audit.annotation;

import ru.ildar.schoolpoint.audit.model.AuditEventType;

/**
 * Интерфейс для сущностей, которые могут быть аудированы.
 *
 * <p>Каждая сущность сама определяет свои audit-метаданные:
 * тип события, тип ресурса, идентификатор, название.
 *
 * <p>Это позволяет DSL определить audit-команду без switch по типу сущности,
 * соблюдая Open/Closed Principle: новая сущность → implements AuditableEntity,
 * без изменений в DSL.
 */
public interface AuditableEntity {

    AuditEventType auditCreateEvent();

    AuditEventType auditUpdateEvent();

    AuditEventType auditDeleteEvent();

    default AuditEventType auditArchivedEvent() {
        throw new UnsupportedOperationException("Archiving not supported for this entity");
    }

    default AuditEventType auditRestoredEvent() {
        throw new UnsupportedOperationException("Restore not supported for this entity");
    }

    String auditResourceType();

    String auditResourceId();

    String auditResourceName();
}
