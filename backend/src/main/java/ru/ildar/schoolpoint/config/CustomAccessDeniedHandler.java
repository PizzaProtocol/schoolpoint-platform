package ru.ildar.schoolpoint.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;

import java.io.IOException;

@Component
public class CustomAccessDeniedHandler implements AccessDeniedHandler {

    private static final Logger log = LoggerFactory.getLogger(CustomAccessDeniedHandler.class);
    private final ObjectMapper objectMapper;
    private final AuditFailureHandler auditFailureHandler;

    public CustomAccessDeniedHandler(ObjectMapper objectMapper, AuditFailureHandler auditFailureHandler) {
        this.objectMapper = objectMapper;
        this.auditFailureHandler = auditFailureHandler;
    }

    @Override
    public void handle(
            HttpServletRequest request,
            HttpServletResponse response,
            AccessDeniedException accessDeniedException
    ) throws IOException {
        String originalUri = resolveOriginalUri(request);
        String method = request.getMethod();
        log.warn("[403 GENERATED] URI: {} {} - exception: {}", method, originalUri, accessDeniedException.getMessage());

        auditFailureHandler.handleFailure(accessDeniedException, request, AuditEventType.ACCESS_DENIED);

        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);

        ErrorResponse errorResponse = ErrorResponse.of(
                "https://schoolpoint.ru/errors/access-denied",
                "Access Denied",
                HttpServletResponse.SC_FORBIDDEN,
                "You do not have permission to access this resource",
                originalUri
        );

        response.getWriter().write(objectMapper.writeValueAsString(errorResponse));
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute("audit.originalUri");
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }
}
