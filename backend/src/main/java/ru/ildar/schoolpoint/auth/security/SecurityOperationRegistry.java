package ru.ildar.schoolpoint.auth.security;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class SecurityOperationRegistry {

    private static final Logger log = LoggerFactory.getLogger(SecurityOperationRegistry.class);

    private final List<OperationMapping> mappings;

    public SecurityOperationRegistry() {
        this.mappings = new ArrayList<>();
        registerMappings();
    }

    private void registerMappings() {
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/auth/password/change", "POST"),
            SecurityCapability.PASSWORD_CHANGE
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/auth/change-password-required", "POST"),
            SecurityCapability.PASSWORD_CHANGE
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/account/email/**", "GET"),
            SecurityCapability.EMAIL_CHANGE
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/account/email/**", "POST"),
            SecurityCapability.EMAIL_CHANGE
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/account/email/**", "DELETE"),
            SecurityCapability.EMAIL_CHANGE
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/identity/me", "GET"),
            SecurityCapability.SELF_VIEW
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/users/me", "GET"),
            SecurityCapability.SELF_VIEW
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/users/me/settings", "GET"),
            SecurityCapability.SELF_VIEW
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/users/me/settings", "PUT"),
            SecurityCapability.SELF_VIEW
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/profile/preferences", "GET"),
            SecurityCapability.SELF_VIEW
        ));
        mappings.add(new OperationMapping(
            new AntPathRequestMatcher("/api/v1/auth/logout", "POST"),
            SecurityCapability.LOGOUT
        ));
    }

    public SecurityCapability resolve(HttpServletRequest request) {
        String requestUri = request.getRequestURI();
        String method = request.getMethod();
        log.info("[SECURITY_AUDIT] SecurityOperationRegistry.resolve() called - URI: {}, Method: {}", requestUri, method);

        for (OperationMapping mapping : mappings) {
            if (mapping.matcher.matches(request)) {
                log.info("[SECURITY_AUDIT] SecurityOperationRegistry - Matched capability: {}", mapping.capability);
                return mapping.capability;
            }
        }
        log.info("[SECURITY_AUDIT] SecurityOperationRegistry - No match, returning BUSINESS_OPERATION");
        return SecurityCapability.BUSINESS_OPERATION;
    }

    private record OperationMapping(RequestMatcher matcher, SecurityCapability capability) {
    }
}
