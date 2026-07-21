package ru.ildar.schoolpoint.audit.exception;

/**
 * Исключение при попытке аудировать сущность, которая не поддерживается.
 */
public class UnsupportedAuditEntityException extends AuditException {

    public UnsupportedAuditEntityException(String message) {
        super(message);
    }

    public UnsupportedAuditEntityException(String message, Throwable cause) {
        super(message, cause);
    }
}
