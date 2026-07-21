package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditEventType;

/**
 * Безопасная no-op имплементация {@link AuditAttemptContext} для использования
 * вне HTTP-запроса.
 *
 * <p>Используется в фоновых задачах (scheduler, outbox recovery),
 * при старте приложения (ApplicationReadyEvent, BootstrapCoordinator)
 * и в любых других контекстах, где {@code DispatcherServlet} не активен.
 *
 * <p>Методы {@link #beginAttempt} и {@link #markDispatched} не выполняют
 * никаких действий — в не-HTTP контекстах отслеживание попытки аудита
 * не требуется, так как FAILED-событие не формируется автоматически
 * (нет {@link ru.ildar.schoolpoint.audit.filter.AuditContextFilter}).
 */
@Component
public class SystemAuditAttemptContext implements AuditAttemptContext {

    @Override
    public void beginAttempt(AuditEventType eventType, String resourceType,
                              String resourceId, String resourceName) {
        // Вне HTTP-запроса отслеживание попытки не требуется
    }

    @Override
    public void markDispatched() {
        // Вне HTTP-запроса отслеживание попытки не требуется
    }

    @Override
    public boolean hasPendingAttempt() {
        return false;
    }

    @Override
    public boolean isPresent() {
        return false;
    }

    @Override
    public boolean isDispatched() {
        return true;
    }

    @Override
    public AuditEventType getEventType() {
        return null;
    }

    @Override
    public String getResourceType() {
        return null;
    }

    @Override
    public String getResourceId() {
        return null;
    }

    @Override
    public String getResourceName() {
        return null;
    }
}
