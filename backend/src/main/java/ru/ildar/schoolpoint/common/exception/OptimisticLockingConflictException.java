package ru.ildar.schoolpoint.common.exception;

/**
 * Exception thrown when optimistic locking conflict is detected.
 * 
 * <p>This exception is used to translate infrastructure-level optimistic locking
 * failures into domain/application-level semantics.
 * 
 * <p>Design principles:
 * - Infrastructure-independent (no Spring dependencies)
 * - Domain/application-level semantic
 * - Wraps original exception for debugging
 * - Distinct from java.util.ConcurrentModificationException
 */
public class OptimisticLockingConflictException extends RuntimeException {

    public OptimisticLockingConflictException(String message) {
        super(message);
    }

    public OptimisticLockingConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
