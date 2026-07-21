package ru.ildar.schoolpoint.common.api;

import java.time.Instant;

public record ApiResponse<T>(
    boolean success,
    T data,
    String message,
    Instant timestamp
) {
    public static <T> ApiResponse<T> success(T data) {
        return new ApiResponse<>(true, data, null, Instant.now());
    }

    public static <T> ApiResponse<T> empty() {
        return new ApiResponse<>(true, null, "Operation completed successfully", Instant.now());
    }
}
