package ru.ildar.schoolpoint.audit.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditAttemptContext;

import java.io.IOException;
import java.util.Map;

/**
 * Единственный fallback-механизм для регистрации контекста аудита.
 *
 * <p>Заполняет {@link AuditAttemptContext} для всех мутационных HTTP-запросов
 * (POST, PUT, PATCH, DELETE) на основе URL и HTTP-метода.
 *
 * <p>Если бизнес-сервис использует {@code audit.record().created(entity)},
 * {@link ru.ildar.schoolpoint.audit.dsl.AuditDsl} перезаписывает контекст
 * точными данными из сущности (ID, name).
 *
 * <p>Если возникает исключение — {@link ru.ildar.schoolpoint.audit.service.AuditFailureHandler}
 * использует контекст для записи FAILED-события с корректным eventType и resourceType.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class AuditContextFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AuditContextFilter.class);

    private static final String API_PREFIX = "/api/v1/";

    private static final Map<String, String> OPERATION_VERBS = Map.of(
        "POST", "CREATE",
        "PUT", "UPDATE",
        "PATCH", "UPDATE",
        "DELETE", "DELETE"
    );

    private static final Map<String, String> SUFFIX_BY_VERB = Map.of(
        "CREATE", "_CREATED",
        "UPDATE", "_UPDATED",
        "DELETE", "_DELETED"
    );

    private final AuditAttemptContext attemptContext;

    public AuditContextFilter(AuditAttemptContext attemptContext) {
        this.attemptContext = attemptContext;
    }

    private static final String ORIGINAL_URI_ATTR = "audit.originalUri";
    private static final String ORIGINAL_METHOD_ATTR = "audit.originalMethod";
    private static final String ORIGINAL_AUTH_ATTR = "audit.originalAuthHeader";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                     HttpServletResponse response,
                                     FilterChain filterChain) throws ServletException, IOException {
        String method = request.getMethod();
        String path = request.getRequestURI();

        request.setAttribute(ORIGINAL_URI_ATTR, path);
        request.setAttribute(ORIGINAL_METHOD_ATTR, method);
        request.setAttribute(ORIGINAL_AUTH_ATTR, request.getHeader("Authorization"));

        if (path != null && path.contains(API_PREFIX)) {
            String verb = OPERATION_VERBS.get(method);
            if (verb != null) {
                registerFromUrl(path, verb);
            }
        }

        filterChain.doFilter(request, response);
    }

    private void registerFromUrl(String path, String verb) {
        String resourceName = extractResourceName(path);
        if (resourceName == null) return;

        String suffix = SUFFIX_BY_VERB.get(verb);
        if (suffix == null) return;

        try {
            AuditEventType eventType = AuditEventType.valueOf(resourceName + suffix);
            attemptContext.beginAttempt(eventType, resourceName, null, null);
        } catch (IllegalArgumentException e) {
            log.trace("AUDIT_CONTEXT_SKIP unknown eventType path={}", path);
        } catch (RuntimeException e) {
            log.warn("AUDIT_CONTEXT_SKIP scope unavailable path={} verb={} error={}", path, verb, e.toString());
        }
    }

    public static String extractResourceName(String path) {
        int prefixIndex = path.indexOf(API_PREFIX);
        if (prefixIndex < 0) return null;

        String resourcePart = path.substring(prefixIndex + API_PREFIX.length());

        if (resourcePart.contains("?")) {
            resourcePart = resourcePart.substring(0, resourcePart.indexOf("?"));
        }

        String[] segments = resourcePart.split("/");

        String lastSignificant = null;
        for (int i = segments.length - 1; i >= 0; i--) {
            String seg = segments[i];
            if (!seg.isEmpty() && !seg.matches("\\d+") && !seg.equals("search")
                && !seg.equals("export") && !seg.equals("audit")) {
                lastSignificant = seg;
                break;
            }
        }

        if (lastSignificant == null) return null;

        String name = lastSignificant.toUpperCase().replace("-", "_");

        if (name.endsWith("_S")) {
            name = name.substring(0, name.length() - 2);
        } else if (name.endsWith("S") && !name.endsWith("SS")) {
            name = name.substring(0, name.length() - 1);
        }

        return name;
    }
}
