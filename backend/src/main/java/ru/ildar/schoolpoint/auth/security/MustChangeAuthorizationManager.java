package ru.ildar.schoolpoint.auth.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.function.Supplier;

@Component
public class MustChangeAuthorizationManager implements AuthorizationManager<RequestAuthorizationContext> {

    private static final Logger log = LoggerFactory.getLogger(MustChangeAuthorizationManager.class);

    private final SecurityOperationRegistry registry;

    public MustChangeAuthorizationManager(SecurityOperationRegistry registry) {
        this.registry = registry;
    }

    @Override
    public AuthorizationDecision check(Supplier<Authentication> authentication, RequestAuthorizationContext context) {
        String requestUri = context.getRequest().getRequestURI();
        String method = context.getRequest().getMethod();
        log.info("[SECURITY_AUDIT] MustChangeAuthorizationManager.check() called - URI: {}, Method: {}", requestUri, method);

        Authentication auth = authentication.get();

        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof CurrentUser currentUser)) {
            log.warn("[SECURITY_AUDIT] MustChangeAuthorizationManager - No authenticated CurrentUser, denying access - URI: {}, Method: {}", requestUri, method);
            return new AuthorizationDecision(false);
        }

        log.info("[SECURITY_AUDIT] MustChangeAuthorizationManager - User: {}, mustChangePassword: {}", currentUser.userId(), currentUser.mustChangePassword());

        if (!currentUser.mustChangePassword()) {
            log.info("[SECURITY_AUDIT] MustChangeAuthorizationManager - mustChangePassword=false, granting access - URI: {}, Method: {}, UserId: {}", requestUri, method, currentUser.userId());
            return new AuthorizationDecision(true);
        }

        SecurityCapability capability = registry.resolve(context.getRequest());
        log.info("[SECURITY_AUDIT] MustChangeAuthorizationManager - Resolved capability: {} for URI: {}, Method: {}, UserId: {}", capability, requestUri, method, currentUser.userId());

        if (capability == SecurityCapability.PASSWORD_CHANGE
            || capability == SecurityCapability.EMAIL_CHANGE
            || capability == SecurityCapability.SELF_VIEW
            || capability == SecurityCapability.LOGOUT) {
            log.info("[SECURITY_AUDIT] MustChangeAuthorizationManager - Capability {} allowed, granting access - URI: {}, Method: {}, UserId: {}", capability, requestUri, method, currentUser.userId());
            return new AuthorizationDecision(true);
        }

        log.warn("[SECURITY_AUDIT] MustChangeAuthorizationManager - Capability {} denied, blocking access - URI: {}, Method: {}, UserId: {}", capability, requestUri, method, currentUser.userId());
        return new AuthorizationDecision(false);
    }
}
