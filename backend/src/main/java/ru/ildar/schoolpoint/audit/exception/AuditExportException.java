package ru.ildar.schoolpoint.audit.exception;

public class AuditExportException extends RuntimeException {

    public AuditExportException(String message, Throwable cause) {
        super(message, cause);
    }

    public AuditExportException(String message) {
        super(message);
    }
}
