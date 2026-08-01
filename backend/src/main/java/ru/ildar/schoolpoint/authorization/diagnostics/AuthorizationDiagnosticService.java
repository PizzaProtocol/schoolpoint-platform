package ru.ildar.schoolpoint.authorization.diagnostics;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerExecutionChain;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.time.Instant;
import java.util.Collection;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AuthorizationDiagnosticService {

    private static final Logger log = LoggerFactory.getLogger(AuthorizationDiagnosticService.class);
    private static final Pattern PERMISSION_PATTERN = Pattern.compile(
            "hasAuthority\\(T\\(.*?PermissionCode\\)\\.(\\w+)\\)"
    );

    private final AuthorizationDiagnosticProperties properties;
    private final RequestMappingHandlerMapping handlerMapping;

    public AuthorizationDiagnosticService(AuthorizationDiagnosticProperties properties,
                                          @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping handlerMapping) {
        this.properties = properties;
        this.handlerMapping = handlerMapping;
    }

    public boolean isEnabled() {
        return properties.isEnabled();
    }

    public AuthorizationDiagnosticResponse buildResponse(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            return AuthorizationDiagnosticResponse.production();
        }

        String requestId = UUID.randomUUID().toString().substring(0, 8);
        String requiredPermission = extractRequiredPermission(request);

        return new AuthorizationDiagnosticResponse(
                "ACCESS_DENIED",
                "Access denied",
                requiredPermission,
                request.getMethod(),
                resolveOriginalUri(request),
                Instant.now().toString(),
                requestId
        );
    }

    public void logDiagnostics(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            log.warn("Access denied: {} {}", request.getMethod(), resolveOriginalUri(request));
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String requiredPermission = extractRequiredPermission(request);
        String originalUri = resolveOriginalUri(request);
        String requestId = UUID.randomUUID().toString().substring(0, 8);
        String ip = request.getRemoteAddr();
        String xForwarded = request.getHeader("X-Forwarded-For");
        String remoteIp = (xForwarded != null) ? xForwarded : ip;

        String userId = "N/A";
        String username = "N/A";
        String displayName = "N/A";
        String roles = "N/A";
        String authorities = "N/A";

        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof ru.ildar.schoolpoint.auth.model.CurrentUser cu) {
            userId = String.valueOf(cu.userId());
            username = cu.username() != null ? cu.username() : "N/A";
            displayName = cu.displayName() != null ? cu.displayName() : "N/A";
            roles = cu.roles() != null && !cu.roles().isEmpty()
                    ? String.join(", ", cu.roles())
                    : "(none)";
        }

        Collection<? extends GrantedAuthority> grantedAuthorities = (auth != null) ? auth.getAuthorities() : null;
        if (grantedAuthorities != null && !grantedAuthorities.isEmpty()) {
            authorities = grantedAuthorities.stream()
                    .map(GrantedAuthority::getAuthority)
                    .reduce((a, b) -> a + ", " + b)
                    .orElse("(none)");
        } else {
            authorities = "(none)";
        }

        String sep = "-".repeat(48);
        log.warn("\n{}\nAUTHORIZATION FAILED\n\nUser\n\nid = {}\nusername = {}\ndisplayName = {}\n\nroles\n{}\n\nauthorities\n{}\n\nRequired permission\n{}\n\nHTTP\n{}\n{}\n\nIP\n{}\n\nRequestId\n{}\n{}",
                sep, userId, username, displayName, roles, authorities,
                requiredPermission != null ? requiredPermission : "(unknown)",
                request.getMethod(), originalUri,
                remoteIp,
                requestId,
                sep);
    }

    public String extractRequiredPermission(HttpServletRequest request) {
        try {
            HandlerExecutionChain chain = handlerMapping.getHandler(request);
            if (chain == null) return null;

            Object handler = chain.getHandler();
            if (!(handler instanceof HandlerMethod handlerMethod)) return null;

            PreAuthorize preAuthorize = handlerMethod.getMethodAnnotation(PreAuthorize.class);
            if (preAuthorize == null) return null;

            String expression = preAuthorize.value();
            var matcher = PERMISSION_PATTERN.matcher(expression);
            if (matcher.find()) {
                return matcher.group(1);
            }
        } catch (Exception e) {
            log.trace("Could not extract required permission", e);
        }
        return null;
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute("audit.originalUri");
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }
}
