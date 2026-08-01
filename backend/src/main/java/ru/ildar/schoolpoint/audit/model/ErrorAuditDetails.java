package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Objects;

public record ErrorAuditDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("reason") String reason,
    @JsonProperty("technicalDetails") String technicalDetails,
    @JsonProperty("exceptionType") String exceptionType,
    @JsonProperty("errorCode") ErrorCode errorCode,
    @JsonProperty("httpMethod") String httpMethod,
    @JsonProperty("requestPath") String requestPath,
    @JsonProperty("statusCode") Integer statusCode,
    @JsonProperty("authHeaderPresent") Boolean authHeaderPresent,
    @JsonProperty("requiredPermission") String requiredPermission
) implements AuditDetails {

    public static final String SCHEMA = "error@1";

    private static final String DEFAULT_REASON = "Внутренняя ошибка сервера";

    @JsonCreator
    public ErrorAuditDetails {
        Objects.requireNonNull(reason, "reason must not be null");
        Objects.requireNonNull(exceptionType, "exceptionType must not be null");
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason) {
        return of(ex, httpMethod, requestPath, reason, resolveStatus(ex), null, null, null);
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, Integer statusCode) {
        return of(ex, httpMethod, requestPath, reason, statusCode, null, null, null);
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, Boolean authHeaderPresent) {
        return of(ex, httpMethod, requestPath, reason, resolveStatus(ex), authHeaderPresent, null, null);
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, Boolean authHeaderPresent, ErrorCode errorCode) {
        return of(ex, httpMethod, requestPath, reason, resolveStatus(ex), authHeaderPresent, errorCode, null);
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, Boolean authHeaderPresent, ErrorCode errorCode, String requiredPermission) {
        return of(ex, httpMethod, requestPath, reason, resolveStatus(ex), authHeaderPresent, errorCode, requiredPermission);
    }

    public static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, ErrorCode errorCode) {
        return of(ex, httpMethod, requestPath, reason, resolveStatus(ex), null, errorCode, null);
    }

    private static ErrorAuditDetails of(Throwable ex, String httpMethod, String requestPath, String reason, Integer statusCode, Boolean authHeaderPresent, ErrorCode errorCode, String requiredPermission) {
        ErrorCode code = errorCode != null ? errorCode : ErrorCode.INTERNAL_ERROR;
        String techDetails = ex.getClass().getName() + ": " + ex.getMessage();
        String safeReason = reason != null && !reason.isBlank() ? reason : DEFAULT_REASON;
        return new ErrorAuditDetails(SCHEMA, safeReason, techDetails, ex.getClass().getSimpleName(), code, httpMethod, requestPath, statusCode, authHeaderPresent, requiredPermission);
    }

    private static Integer resolveStatus(Throwable ex) {
        return switch (ex.getClass().getSimpleName()) {
            case "NotFoundException", "NoResourceFoundException", "EntityNotFoundException" -> 404;
            case "BadCredentialsException", "UnauthorizedException" -> 401;
            case "AccessDeniedException", "ForbiddenException" -> 403;
            case "DuplicateException", "ConflictException" -> 409;
            case "MethodArgumentNotValidException", "ConstraintViolationException" -> 422;
            case "HttpRequestMethodNotSupportedException" -> 405;
            case "DataIntegrityViolationException" -> 409;
            default -> 500;
        };
    }

    @Override
    public String schema() {
        return schema;
    }
}
