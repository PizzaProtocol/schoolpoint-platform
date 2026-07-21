package ru.ildar.schoolpoint.common.api;

import java.time.Instant;
import java.util.Map;

public record ApiErrorResponse(
    boolean success,
    String code,
    String message,
    Instant timestamp,
    Map<String, Object> details
) {
    public static ApiErrorResponse error(String code, String message) {
        return new ApiErrorResponse(false, code, message, Instant.now(), null);
    }
    
    public static ApiErrorResponse error(String code, String message, Map<String, Object> details) {
        return new ApiErrorResponse(false, code, message, Instant.now(), details);
    }
}
