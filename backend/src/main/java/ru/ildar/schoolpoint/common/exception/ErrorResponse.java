package ru.ildar.schoolpoint.common.exception;

import java.util.List;

public record ErrorResponse(
        String message,
        String code,
        String resource,
        String childResource,
        List<FieldError> errors,
        Long existingDraftId,
        java.util.Map<String, Object> details
) {
    public ErrorResponse(String message, String code) {
        this(message, code, null, null, null, null, null);
    }

    public ErrorResponse(String message, String code, String resource, String childResource) {
        this(message, code, resource, childResource, null, null, null);
    }

    public ErrorResponse(String message, String code, Long existingDraftId) {
        this(message, code, null, null, null, existingDraftId, null);
    }

    public static ErrorResponse validation(List<FieldError> errors) {
        return new ErrorResponse("Validation failed", "VALIDATION_ERROR", null, null, errors, null, null);
    }

    public static ErrorResponse of(String type, String title, int status, String detail, String instance) {
        return new ErrorResponse(title + ": " + detail, String.valueOf(status));
    }

    /**
     * Ошибка конкретного поля запроса: имя поля, отклонённое значение и причина.
     */
    public record FieldError(String field, Object rejectedValue, String message) {
    }
}
