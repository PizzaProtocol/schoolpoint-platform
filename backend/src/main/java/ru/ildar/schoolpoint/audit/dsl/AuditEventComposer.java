package ru.ildar.schoolpoint.audit.dsl;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.List;
import java.util.Map;

/**
 * Сервис сборки и публикации событий аудита.
 *
 * <p>Принимает {@link AuditRecord} от {@link AuditDsl} и выполняет:
 * <ol>
 *   <li>Разрешение diff (если передан previousState)</li>
 *   <li>Построение snapshot (если запрошен)</li>
 *   <li>Создание {@link AuditDomainEvent}</li>
 *   <li>Публикацию через {@link ApplicationEventPublisher}</li>
 * </ol>
 *
 * <p>Единственная точка, где {@link AuditDiffService} и
 * {@link ApplicationEventPublisher} используются совместно.
 * DSL не имеет зависимостей от этих компонентов.
 */
@Service
public class AuditEventComposer {

    private final AuditDiffService auditDiffService;
    private final ApplicationEventPublisher eventPublisher;

    public AuditEventComposer(AuditDiffService auditDiffService,
                               ApplicationEventPublisher eventPublisher) {
        this.auditDiffService = auditDiffService;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Собирает и публикует событие аудита на основе данных из DSL.
     */
    public void composeAndDispatch(AuditRecord record) {
        AuditDetails details = resolveDetails(record);
        AuditDomainEvent event = new AuditDomainEvent(
            record.eventType(),
            record.resourceType(),
            record.resourceId(),
            record.resourceName(),
            details,
            record.result(),
            record.actorId(),
            record.actorUsername(),
            record.actorDisplayName(),
            record.actorRoles()
        );
        eventPublisher.publishEvent(event);
    }

    private AuditDetails resolveDetails(AuditRecord record) {
        if (record.hasCustomDetails()) {
            return record.customDetails();
        }

        String type = record.resourceType();
        String id = record.resourceId();
        String name = record.resourceName();
        String action = record.action();

        List<ContentDetails.FieldChange> changes = resolveChanges(record);
        Map<String, Object> snapshot = resolveSnapshot(record);

        return ContentDetails.of(type, id, name, action, changes, snapshot);
    }

    private List<ContentDetails.FieldChange> resolveChanges(AuditRecord record) {
        if (record.providedChanges() != null) {
            return record.providedChanges();
        }
        if (record.previousState() != null && record.storedEntity() != null) {
            return auditDiffService.compare(record.previousState(), record.storedEntity());
        }
        return null;
    }

    private Map<String, Object> resolveSnapshot(AuditRecord record) {
        if (!record.snapshotRequested()) return null;
        Object source = record.snapshotSource();
        if (source == null) return null;
        return auditDiffService.snapshot(source);
    }
}
