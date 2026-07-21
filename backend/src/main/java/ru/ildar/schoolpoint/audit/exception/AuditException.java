package ru.ildar.schoolpoint.audit.exception;

/**
 * Базовое исключение для всех ошибок модуля аудита.
 */
public class AuditException extends RuntimeException {

    public AuditException(String message) {
        super(message);
    }

    public AuditException(String message, Throwable cause) {
        super(message, cause);
    }
}
