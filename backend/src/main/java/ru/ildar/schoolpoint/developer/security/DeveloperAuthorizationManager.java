package ru.ildar.schoolpoint.developer.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.developer.service.DeveloperSessionService;

import java.util.function.Supplier;

@Component
public class DeveloperAuthorizationManager implements AuthorizationManager<RequestAuthorizationContext> {

    private static final Logger log = LoggerFactory.getLogger(DeveloperAuthorizationManager.class);

    private final DeveloperSessionService sessionService;

    public DeveloperAuthorizationManager(DeveloperSessionService sessionService) {
        this.sessionService = sessionService;
    }

    @Override
    public AuthorizationDecision check(Supplier<Authentication> authentication,
                                        RequestAuthorizationContext context) {
        String uri = context.getRequest().getRequestURI();
        String method = context.getRequest().getMethod();

        log.debug("[DEV_AUTH] Checking access: {} {}", method, uri);

        Authentication auth = authentication.get();

        if (auth == null || !auth.isAuthenticated()) {
            log.warn("[DEV_AUTH] Denied — not authenticated: {} {}", method, uri);
            return new AuthorizationDecision(false);
        }

        if (!(auth.getPrincipal() instanceof CurrentUser currentUser)) {
            log.warn("[DEV_AUTH] Denied — principal is not CurrentUser: {} {}", method, uri);
            return new AuthorizationDecision(false);
        }

        if (!currentUser.roles().contains("SYSTEM_ADMIN")) {
            log.warn("[DEV_AUTH] Denied — not SYSTEM_ADMIN: {} {} (user={})",
                method, uri, currentUser.userId());
            return new AuthorizationDecision(false);
        }

        var session = sessionService.currentSession();
        if (!session.isActive()) {
            log.warn("[DEV_AUTH] Denied — no active developer session: {} {}", method, uri);
            return new AuthorizationDecision(false);
        }

        String requestUsername = currentUser.username();
        if (requestUsername == null || !requestUsername.equals(session.principalName())) {
            log.warn("[DEV_AUTH] Denied — session owned by {} but request by {}: {} {}",
                session.principalName(), requestUsername, method, uri);
            return new AuthorizationDecision(false);
        }

        log.debug("[DEV_AUTH] Granted: {} {}", method, uri);
        return new AuthorizationDecision(true);
    }
}
