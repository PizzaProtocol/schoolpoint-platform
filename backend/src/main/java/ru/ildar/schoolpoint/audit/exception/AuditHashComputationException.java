package ru.ildar.schoolpoint.audit.exception;

/**
 * Исключение при вычислении хэша записи аудита.
 */
public class AuditHashComputationException extends AuditException {

    private final Reason reason;

    public AuditHashComputationException(Reason reason, String message, Throwable cause) {
        super("[%s] %s".formatted(reason, message), cause);
        this.reason = reason;
    }

    public AuditHashComputationException(Reason reason, String message) {
        super("[%s] %s".formatted(reason, message));
        this.reason = reason;
    }

    public Reason getReason() {
        return reason;
    }

    public enum Reason {
        CANONICAL_SERIALIZATION_FAILED,
        HASH_ALGORITHM_NOT_AVAILABLE,
        PREVIOUS_HASH_RETRIEVAL_FAILED,
        CHAIN_STATE_LOCK_FAILED,
        CHAIN_INTEGRITY_VIOLATION
    }
}
