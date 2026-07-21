package ru.ildar.schoolpoint.audit.service;

import org.springframework.context.annotation.Scope;
import org.springframework.context.annotation.ScopedProxyMode;
import org.springframework.stereotype.Component;
import org.springframework.web.context.WebApplicationContext;
import ru.ildar.schoolpoint.audit.model.AuditEventType;

/**
 * Request-scoped контекст попытки аудита в рамках HTTP-запроса.
 *
 * <p>Заполняется {@link ru.ildar.schoolpoint.audit.filter.AuditContextFilter}
 * (базовый контекст из URL) и уточняется через
 * {@link ru.ildar.schoolpoint.audit.dsl.AuditDsl} (точные данные сущности).
 *
 * <p>Использует {@link ScopedProxyMode#TARGET_CLASS} для ленивого создания
 * в рамках каждого HTTP-запроса. Вне HTTP-запроса (scheduler, startup) не доступен —
 * для этих сценариев используется {@link SystemAuditAttemptContext}.
 */
@Component
@Scope(scopeName = WebApplicationContext.SCOPE_REQUEST, proxyMode = ScopedProxyMode.TARGET_CLASS)
public class HttpAuditAttemptContext implements AuditAttemptContext {

    private AuditEventType eventType;
    private String resourceType;
    private String resourceId;
    private String resourceName;
    private boolean dispatched;

    @Override
    public void beginAttempt(AuditEventType eventType, String resourceType,
                              String resourceId, String resourceName) {
        this.eventType = eventType;
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.resourceName = resourceName;
        this.dispatched = false;
    }

    @Override
    public void markDispatched() {
        this.dispatched = true;
    }

    @Override
    public boolean hasPendingAttempt() {
        return eventType != null && !dispatched;
    }

    @Override
    public boolean isPresent() {
        return eventType != null;
    }

    @Override
    public boolean isDispatched() {
        return dispatched;
    }

    @Override
    public AuditEventType getEventType() {
        return eventType;
    }

    @Override
    public String getResourceType() {
        return resourceType;
    }

    @Override
    public String getResourceId() {
        return resourceId;
    }

    @Override
    public String getResourceName() {
        return resourceName;
    }
}
