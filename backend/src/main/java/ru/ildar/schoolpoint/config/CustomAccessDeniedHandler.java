package ru.ildar.schoolpoint.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;

import java.io.IOException;

@Component
public class CustomAccessDeniedHandler implements AccessDeniedHandler {

    private final ObjectMapper objectMapper;
    private final AuditFailureHandler auditFailureHandler;
    private final AuthorizationDiagnosticService diagnosticService;

    public CustomAccessDeniedHandler(ObjectMapper objectMapper,
                                     AuditFailureHandler auditFailureHandler,
                                     AuthorizationDiagnosticService diagnosticService) {
        this.objectMapper = objectMapper;
        this.auditFailureHandler = auditFailureHandler;
        this.diagnosticService = diagnosticService;
    }

    @Override
    public void handle(
            HttpServletRequest request,
            HttpServletResponse response,
            AccessDeniedException accessDeniedException
    ) throws IOException {
        auditFailureHandler.handleFailure(accessDeniedException, request, AuditEventType.ACCESS_DENIED);

        diagnosticService.logDiagnostics(request);

        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);

        var diagnosticResponse = diagnosticService.buildResponse(request);
        response.getWriter().write(objectMapper.writeValueAsString(diagnosticResponse));
    }
}
