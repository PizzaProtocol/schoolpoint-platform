package ru.ildar.schoolpoint.authorization.diagnostics;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthorizationDiagnosticResponse(
        String code,
        String message,
        String requiredPermission,
        String requestMethod,
        String requestPath,
        String timestamp,
        String requestId
) {
    public static AuthorizationDiagnosticResponse production() {
        return new AuthorizationDiagnosticResponse(
                "ACCESS_DENIED",
                "Access denied",
                null, null, null, null, null
        );
    }
}
