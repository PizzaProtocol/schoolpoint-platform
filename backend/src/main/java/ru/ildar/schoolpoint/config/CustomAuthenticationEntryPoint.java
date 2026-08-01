package ru.ildar.schoolpoint.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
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
