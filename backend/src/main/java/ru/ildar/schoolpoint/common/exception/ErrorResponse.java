package ru.ildar.schoolpoint.common.exception;

public record ErrorResponse(
        String message,
        String code
) {
    public static ErrorResponse of(String type, String title, int status, String detail, String instance) {
        return new ErrorResponse(title + ": " + detail, String.valueOf(status));
    }
}
