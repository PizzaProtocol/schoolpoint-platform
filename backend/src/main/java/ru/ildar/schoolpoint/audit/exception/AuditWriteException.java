package ru.ildar.schoolpoint.audit.exception;

/**
 * Исключение при сохранении записи аудита.
 */
public class AuditWriteException extends AuditException {

    public AuditWriteException(String message, Throwable cause) {
        super(message, cause);
    }
}
