package ru.ildar.schoolpoint.audit.service;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.ErrorAuditDetails;
import ru.ildar.schoolpoint.audit.model.ErrorCode;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;

import java.util.Objects;

@Service
public class AuditDetailsFactory {

    private static final String ATTR_ORIGINAL_URI = "audit.originalUri";

    private final ErrorReasonResolver errorReasonResolver;
    private final ErrorCodeResolver errorCodeResolver;
    private final AuthorizationDiagnosticService diagnosticService;

    public AuditDetailsFactory(ErrorReasonResolver errorReasonResolver,
                                ErrorCodeResolver errorCodeResolver,
                                AuthorizationDiagnosticService diagnosticService) {
        this.errorReasonResolver = errorReasonResolver;
        this.errorCodeResolver = errorCodeResolver;
        this.diagnosticService = diagnosticService;
    }

    public ErrorAuditDetails createErrorDetails(Throwable exception, HttpServletRequest request) {
        Objects.requireNonNull(exception, "exception must not be null");
        Objects.requireNonNull(request, "request must not be null");

        String originalUri = resolveOriginalUri(request);
        String reason = errorReasonResolver.resolve(exception);
        ErrorCode errorCode = errorCodeResolver.resolve(exception);
        String authHeader = request.getHeader("Authorization");
        Boolean authPresent = authHeader != null && authHeader.startsWith("Bearer ");
        String requiredPermission = diagnosticService.extractRequiredPermission(request);
        return ErrorAuditDetails.of(exception, request.getMethod(), originalUri, reason, authPresent, errorCode, requiredPermission);
    }

    public ErrorAuditDetails createErrorDetails(Throwable exception, String httpMethod, String requestPath) {
        Objects.requireNonNull(exception, "exception must not be null");

        String reason = errorReasonResolver.resolve(exception);
        ErrorCode errorCode = errorCodeResolver.resolve(exception);
        return ErrorAuditDetails.of(exception, httpMethod, requestPath, reason, errorCode);
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute(ATTR_ORIGINAL_URI);
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }
}
