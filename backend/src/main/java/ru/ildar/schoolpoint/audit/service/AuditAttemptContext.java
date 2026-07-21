package ru.ildar.schoolpoint.audit.service;

import ru.ildar.schoolpoint.audit.model.AuditEventType;

/**
 * Контекст текущей попытки аудита.
 *
 * <p>В HTTP-запросе используется {@link HttpAuditAttemptContext} (request-scoped),
 * который автоматически заполняется {@link ru.ildar.schoolpoint.audit.filter.AuditContextFilter}
 * и уточняется через {@link ru.ildar.schoolpoint.audit.dsl.AuditDsl}.
 *
 * <p>Вне HTTP-запроса (startup, scheduler, outbox recovery) используется
 * {@link SystemAuditAttemptContext} — безопасная no-op имплементация,
 * которая не требует наличия {@code DispatcherServlet}.
 *
 * @see HttpAuditAttemptContext
 * @see SystemAuditAttemptContext
 */
public interface AuditAttemptContext {

    void beginAttempt(AuditEventType eventType, String resourceType,
                      String resourceId, String resourceName);

    void markDispatched();

    boolean hasPendingAttempt();

    boolean isPresent();

    boolean isDispatched();

    AuditEventType getEventType();

    String getResourceType();

    String getResourceId();

    String getResourceName();
}
