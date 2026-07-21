package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import ru.ildar.schoolpoint.audit.model.AuditEventType;

/**
 * Делегирующий {@link AuditAttemptContext}, который выбирает имплементацию
 * в зависимости от наличия HTTP-запроса.
 *
 * <p>Внутри HTTP-запроса делегирует {@link HttpAuditAttemptContext}
 * (request-scoped, заполняется через {@link ru.ildar.schoolpoint.audit.filter.AuditContextFilter}).
 *
 * <p>Вне HTTP-запроса (scheduler, ApplicationReadyEvent, OutboxRecovery)
 * делегирует {@link SystemAuditAttemptContext} — безопасная no-op заглушка,
 * не требующая {@code DispatcherServlet}.
 *
 * <p>Все потребители аудита ( {@link ru.ildar.schoolpoint.audit.dsl.Audit},
 * {@link ru.ildar.schoolpoint.audit.dsl.AuditDsl},
 * {@link AuditFailureHandler},
 * {@link ru.ildar.schoolpoint.audit.filter.AuditContextFilter})
 * инжектят этот бин вместо напрямую request-scoped компонента,
 * что гарантирует корректную работу как внутри, так и вне HTTP-запроса.
 */
@Primary
@Component
public class DelegatingAuditAttemptContext implements AuditAttemptContext {

    private static final Logger log = LoggerFactory.getLogger(DelegatingAuditAttemptContext.class);

    private final HttpAuditAttemptContext httpContext;
    private final SystemAuditAttemptContext systemContext;

    public DelegatingAuditAttemptContext(HttpAuditAttemptContext httpContext,
                                          SystemAuditAttemptContext systemContext) {
        this.httpContext = httpContext;
        this.systemContext = systemContext;
    }

    private AuditAttemptContext resolve() {
        if (RequestContextHolder.getRequestAttributes() != null) {
            return httpContext;
        }
        log.trace("AUDIT_CTX using SystemAuditAttemptContext (outside HTTP request)");
        return systemContext;
    }

    @Override
    public void beginAttempt(AuditEventType eventType, String resourceType,
                              String resourceId, String resourceName) {
        resolve().beginAttempt(eventType, resourceType, resourceId, resourceName);
    }

    @Override
    public void markDispatched() {
        resolve().markDispatched();
    }

    @Override
    public boolean hasPendingAttempt() {
        return resolve().hasPendingAttempt();
    }

    @Override
    public boolean isPresent() {
        return resolve().isPresent();
    }

    @Override
    public boolean isDispatched() {
        return resolve().isDispatched();
    }

    @Override
    public AuditEventType getEventType() {
        return resolve().getEventType();
    }

    @Override
    public String getResourceType() {
        return resolve().getResourceType();
    }

    @Override
    public String getResourceId() {
        return resolve().getResourceId();
    }

    @Override
    public String getResourceName() {
        return resolve().getResourceName();
    }
}
