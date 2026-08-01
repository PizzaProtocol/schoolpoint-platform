package ru.ildar.schoolpoint.audit.service;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.filter.AuditContextFilter;
import ru.ildar.schoolpoint.audit.model.AuditContext;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditEventTypes;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.resolver.AuditContextResolver;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.config.JwtService;

import java.util.Map;

import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.AUTH_HEADER;
import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.RAW_TOKEN;

@Service
public class AuditFailureHandler {

    private static final Logger log = LoggerFactory.getLogger(AuditFailureHandler.class);
    private static final String ATTR_ORIGINAL_URI = "audit.originalUri";
    private static final String ATTR_ORIGINAL_METHOD = "audit.originalMethod";

    private static final String BEARER_PREFIX = "Bearer ";

    private static final Map<String, String> VERB_TO_SUFFIX = Map.of(
        "POST", "_CREATED",
        "PUT", "_UPDATED",
        "PATCH", "_UPDATED",
        "DELETE", "_DELETED"
    );

    private final AuditContextResolver contextResolver;
    private final AuditAttemptContext attemptContext;
    private final AuditFailurePersistence persistence;
    private final AuditDetailsFactory detailsFactory;
    private final JwtService jwtService;

    public AuditFailureHandler(AuditContextResolver contextResolver,
                                AuditAttemptContext attemptContext,
                                AuditFailurePersistence persistence,
                                AuditDetailsFactory detailsFactory,
                                JwtService jwtService) {
        this.contextResolver = contextResolver;
        this.attemptContext = attemptContext;
        this.persistence = persistence;
        this.detailsFactory = detailsFactory;
        this.jwtService = jwtService;
    }

    public void handleFailure(Throwable exception, HttpServletRequest request) {
        doHandle(exception, request, null);
    }

    public void handleFailure(Throwable exception, HttpServletRequest request, AuditEventType eventType) {
        doHandle(exception, request, eventType);
    }

    private void doHandle(Throwable exception, HttpServletRequest request, AuditEventType explicitType) {
        if (attemptContext.isDispatched()) {
            log.debug("AUDIT_SKIP_DUPLICATE event already committed for this request");
            return;
        }

        String originalUri = resolveOriginalUri(request);
        String path = request.getMethod() + " " + originalUri;
        if (isPreflight(request)) {
            log.trace("AUDIT_SKIP_PREFLIGHT {}", path);
            return;
        }

        var details = detailsFactory.createErrorDetails(exception, request);
        AuditContext context = resolveActorContext(request);

        AuditEventType eventType;
        String targetType;
        String targetId;
        String targetName;

        if (explicitType != null) {
            eventType = explicitType;
            targetType = null;
            targetId = null;
            targetName = null;
        } else if (attemptContext.hasPendingAttempt()) {
            eventType = AuditEventTypes.failedEventType(attemptContext.getEventType());
            targetType = attemptContext.getResourceType() != null
                ? attemptContext.getResourceType() : "ENDPOINT";
            targetId = attemptContext.getResourceId();
            targetName = attemptContext.getResourceName() != null
                ? attemptContext.getResourceName() : path;
        } else {
            targetType = null;
            targetId = null;
            targetName = null;

            AuditEventType derived = deriveEventType(request);
            if (derived != null) {
                eventType = AuditEventTypes.failedEventType(derived);
            } else {
                eventType = AuditEventType.OPERATION_FAILED;
                log.warn("AUDIT_FALLBACK_OPERATION_FAILED uri={} method={} exception={} actor={}",
                    originalUri, request.getMethod(),
                    exception.getClass().getSimpleName(), context.actorUsername());
            }
        }

        AuditDomainEvent domainEvent = new AuditDomainEvent(
            eventType, targetType, targetId, targetName,
            details, AuditResult.FAILURE,
            context.actorId(), context.actorUsername(),
            context.actorDisplayName(), context.actorRoles()
        );

        AuditCommand command = new AuditCommand(
            domainEvent.eventType(), domainEvent.resourceType(),
            domainEvent.resourceId(), null, domainEvent.resourceName(),
            domainEvent.details(),
            domainEvent.actorId(), domainEvent.actorUsername(),
            domainEvent.actorDisplayName(), domainEvent.actorRoles()
        );

        persistence.persist(command, context);
        attemptContext.markDispatched();

        log.info("AUDIT_FAILURE_RECORDED eventType={} reason={} uri={} {} actor={}",
            eventType, details.reason(), request.getMethod(), originalUri, context.actorUsername());
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute(ATTR_ORIGINAL_URI);
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }

    private static boolean isPreflight(HttpServletRequest request) {
        return "OPTIONS".equalsIgnoreCase(request.getMethod());
    }

    private static AuditEventType deriveEventType(HttpServletRequest request) {
        String path = resolveOriginalUri(request);
        String method = request.getMethod();
        String suffix = VERB_TO_SUFFIX.get(method);
        if (suffix == null) return null;

        String resourceName = AuditContextFilter.extractResourceName(path);
        if (resourceName == null) return null;

        try {
            return AuditEventType.valueOf(resourceName + suffix);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private AuditContext resolveActorContext(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        if (auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)) {
            Object principal = auth.getPrincipal();
            if (principal instanceof CurrentUser cu) {
                return AuditContext.user(cu);
            }
            return AuditContext.user(null, auth.getName());
        }

        if (auth instanceof AnonymousAuthenticationToken) {
            return AuditContext.anonymous(auth.getName());
        }

        String rawToken = extractRawToken(request);
        if (rawToken != null) {
            Long userId = jwtService.extractSubjectIgnoringExpiration(rawToken);
            if (userId != null) {
                return AuditContext.user(userId, String.valueOf(userId));
            }
            return AuditContext.unauthorized();
        }

        boolean hasBearerHeader = hasBearerAuthHeader(request);
        if (hasBearerHeader) {
            return AuditContext.unauthorized();
        }

        return AuditContext.unauthorized();
    }

    private static boolean hasBearerAuthHeader(HttpServletRequest request) {
        if (request == null) return false;
        String header = extractAuthHeader(request);
        return header != null && header.startsWith(BEARER_PREFIX);
    }

    private static String extractAuthHeader(HttpServletRequest request) {
        if (request == null) return null;
        String header = (String) request.getAttribute(AUTH_HEADER);
        if (header != null) return header;
        return request.getHeader("Authorization");
    }

    private static String extractRawToken(HttpServletRequest request) {
        if (request == null) return null;
        return (String) request.getAttribute(RAW_TOKEN);
    }
}
