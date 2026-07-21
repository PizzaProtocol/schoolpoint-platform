package ru.ildar.schoolpoint.audit.dsl;

import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.audit.service.AuditAttemptContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.List;
import java.util.Objects;

/**
 * Декларативный DSL для построения и публикации событий аудита.
 *
 * <p>Отвечает только за накопление данных через цепочку вызовов.
 * Не содержит логики вычисления diff, построения snapshot или публикации.
 * Все эти обязанности делегированы {@link AuditEventComposer}.
 *
 * <p>Бизнес-сервисы используют высокоуровневый API:
 * <pre>{@code
 * audit.record()
 *     .created(subject)       // subject implements AuditableEntity
 *     .by(currentUser)
 *     .commit();
 * }</pre>
 *
 * <p>DSL самостоятельно определяет:
 * <ul>
 *   <li>тип события (через {@link AuditableEntity#auditCreateEvent()})</li>
 *   <li>тип ресурса (через {@link AuditableEntity#auditResourceType()})</li>
 *   <li>идентификатор и название (через {@link AuditableEntity})</li>
 * </ul>
 *
 * <p>Бизнес-сервисы не содержат знаний об:
 * <ul>
 *   <li>{@link AuditEventType}</li>
 *   <li>{@link ContentDetails}</li>
 *   <li>{@link AuditResult}</li>
 *   <li>механизме публикации событий</li>
 * </ul>
 */
public class AuditDsl {

    private final AuditEventComposer composer;
    private final AuditAttemptContext attemptContext;

    private AuditEventType eventType;
    private String resourceType;
    private String resourceId;
    private String resourceName;
    private String action;
    private AuditDetails customDetails;
    private Object previousState;
    private Object storedEntity;
    private List<ContentDetails.FieldChange> providedChanges;
    private boolean snapshotRequested;
    private Long actorId;
    private String actorUsername;
    private String actorDisplayName;
    private List<String> actorRoles;
    private AuditResult result = AuditResult.SUCCESS;

    AuditDsl(AuditEventComposer composer, AuditAttemptContext attemptContext) {
        this.composer = composer;
        this.attemptContext = attemptContext;
    }

    // ──────────────────────────────────────────────
    // Высокоуровневый декларативный API
    // ──────────────────────────────────────────────

    public <T extends AuditableEntity> AuditDsl created(T entity) {
        this.eventType = entity.auditCreateEvent();
        initFrom(entity, "CREATED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl updated(T entity) {
        this.eventType = entity.auditUpdateEvent();
        initFrom(entity, "UPDATED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl updated(T entity, List<ContentDetails.FieldChange> changes) {
        this.eventType = entity.auditUpdateEvent();
        initFrom(entity, "UPDATED");
        this.providedChanges = changes;
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl deleted(T entity) {
        this.eventType = entity.auditDeleteEvent();
        initFrom(entity, "DELETED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl archived(T entity) {
        this.eventType = entity.auditArchivedEvent();
        initFrom(entity, "ARCHIVED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl restored(T entity) {
        this.eventType = entity.auditRestoredEvent();
        initFrom(entity, "RESTORED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl activated(T entity) {
        this.eventType = entity.auditUpdateEvent();
        initFrom(entity, "ACTIVATED");
        registerAttempt();
        return this;
    }

    public <T extends AuditableEntity> AuditDsl deactivated(T entity) {
        this.eventType = entity.auditUpdateEvent();
        initFrom(entity, "DEACTIVATED");
        registerAttempt();
        return this;
    }

    // ──────────────────────────────────────────────
    // Diff и Snapshot
    // ──────────────────────────────────────────────

    /**
     * Сохраняет ссылку на предыдущее состояние сущности.
     *
     * <p>Diff будет вычислен в {@link AuditEventComposer#composeAndDispatch(AuditRecord)}.
     */
    public <T> AuditDsl from(T previousState) {
        this.previousState = previousState;
        return this;
    }

    /**
     * Отмечает, что необходимо построить snapshot текущего состояния сущности.
     *
     * <p>Snapshot будет построен в {@link AuditEventComposer#composeAndDispatch(AuditRecord)}.
     */
    public AuditDsl snapshot() {
        this.snapshotRequested = true;
        return this;
    }

    // ──────────────────────────────────────────────
    // Actor
    // ──────────────────────────────────────────────

    public AuditDsl by(CurrentUser currentUser) {
        if (currentUser != null) {
            this.actorId = currentUser.userId();
            this.actorUsername = currentUser.username();
            this.actorDisplayName = currentUser.displayName();
            this.actorRoles = currentUser.roles();
        }
        return this;
    }

    public AuditDsl by(Long actorId, String actorUsername, String actorDisplayName, List<String> actorRoles) {
        this.actorId = actorId;
        this.actorUsername = actorUsername;
        this.actorDisplayName = actorDisplayName;
        this.actorRoles = actorRoles;
        return this;
    }

    // ──────────────────────────────────────────────
    // Custom
    // ──────────────────────────────────────────────

    public AuditDsl custom(AuditEventType eventType, String resourceType, String resourceId,
                            String resourceName, AuditDetails details) {
        this.eventType = eventType;
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.resourceName = resourceName;
        this.customDetails = details;
        registerAttempt();
        return this;
    }

    // ──────────────────────────────────────────────
    // Internal API — только для использования внутри audit-модуля
    // ──────────────────────────────────────────────

    AuditDsl event(AuditEventType eventType) {
        this.eventType = eventType;
        return this;
    }

    AuditDsl resource(String resourceType, String resourceId, String resourceName) {
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.resourceName = resourceName;
        return this;
    }

    AuditDsl details(AuditDetails details) {
        this.customDetails = details;
        return this;
    }

    AuditDsl changes(List<ContentDetails.FieldChange> changes) {
        this.providedChanges = changes;
        return this;
    }

    AuditDsl result(AuditResult result) {
        this.result = result;
        return this;
    }

    // ──────────────────────────────────────────────
    // Commit
    // ──────────────────────────────────────────────

    /**
     * Собирает все накопленные данные в {@link AuditRecord} и передаёт
     * в {@link AuditEventComposer} для финальной сборки и публикации.
     */
    public void commit() {
        Objects.requireNonNull(eventType, "Event type not set. Use .created(entity), .updated(entity), "
            + ".deleted(entity), .archived(entity), or .event(type).");
        Objects.requireNonNull(resourceType, "Resource not set. Use .created(entity) or .resource(type, id, name).");

        composer.composeAndDispatch(toRecord());
        attemptContext.markDispatched();
    }

    // ──────────────────────────────────────────────
    // Internal
    // ──────────────────────────────────────────────

    private <T extends AuditableEntity> AuditDsl initFrom(T entity, String action) {
        this.resourceType = entity.auditResourceType();
        this.resourceId = entity.auditResourceId();
        this.resourceName = entity.auditResourceName();
        this.action = action;
        this.storedEntity = entity;
        return this;
    }

    private void registerAttempt() {
        attemptContext.beginAttempt(eventType, resourceType, resourceId, resourceName);
    }

    private AuditRecord toRecord() {
        return new AuditRecord(
            eventType, resourceType, resourceId, resourceName,
            action, customDetails,
            previousState, storedEntity, providedChanges, snapshotRequested,
            actorId, actorUsername, actorDisplayName, actorRoles, result
        );
    }
}
