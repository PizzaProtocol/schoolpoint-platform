package ru.ildar.schoolpoint.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;

import java.io.IOException;

@Component
public class CustomAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private static final Logger log = LoggerFactory.getLogger(CustomAuthenticationEntryPoint.class);
    private static final String ATTR_ORIGINAL_URI = "audit.originalUri";
    private static final String ATTR_ORIGINAL_METHOD = "audit.originalMethod";
    private static final String ATTR_ORIGINAL_AUTH = "audit.originalAuthHeader";

    private final ObjectMapper objectMapper;
    private final AuditFailureHandler auditFailureHandler;

    public CustomAuthenticationEntryPoint(ObjectMapper objectMapper, AuditFailureHandler auditFailureHandler) {
        this.objectMapper = objectMapper;
        this.auditFailureHandler = auditFailureHandler;
    }

    @Override
    public void commence(
            HttpServletRequest request,
            HttpServletResponse response,
            AuthenticationException authException
    ) throws IOException {
        String originalUri = resolveOriginalUri(request);
        String method = resolveOriginalMethod(request);

        logAuthDiagnostic(originalUri, authException);

        auditFailureHandler.handleFailure(authException, request, AuditEventType.AUTHENTICATION_REQUIRED);

        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);

        ErrorResponse errorResponse = ErrorResponse.of(
                "https://schoolpoint.ru/errors/unauthorized",
                "Unauthorized",
                HttpServletResponse.SC_UNAUTHORIZED,
                "Authentication required",
                originalUri
        );

        response.getWriter().write(objectMapper.writeValueAsString(errorResponse));
    }

    private static void logAuthDiagnostic(String uri, AuthenticationException exception) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        log.warn("[AUTH_DIAG] 401 for URI: {} - exceptionType: {}", uri, exception.getClass().getSimpleName());

        if (auth == null) {
            log.warn("[AUTH_DIAG] SecurityContext: NO authentication");
        } else if (auth instanceof AnonymousAuthenticationToken) {
            log.warn("[AUTH_DIAG] SecurityContext: ANONYMOUS - principal: {}, authorities: {}",
                auth.getPrincipal(), auth.getAuthorities());
        } else {
            log.warn("[AUTH_DIAG] SecurityContext: authenticated={}, class={}, name={}, principal={}, authorities={}",
                auth.isAuthenticated(), auth.getClass().getSimpleName(),
                auth.getName(), auth.getPrincipal(), auth.getAuthorities());
        }
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute(ATTR_ORIGINAL_URI);
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }

    private static String resolveOriginalMethod(HttpServletRequest request) {
        String attr = (String) request.getAttribute(ATTR_ORIGINAL_METHOD);
        if (attr != null) return attr;
        return request.getMethod();
    }
}
