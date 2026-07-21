package ru.ildar.schoolpoint.config.logging;

import org.springframework.dao.DataAccessException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;

/**
 * Classifies exceptions into categories for appropriate log levels and MDC context.
 *
 * Usage in GlobalExceptionHandler:
 * <pre>
 * ExceptionCategory category = ExceptionClassifier.classify(ex);
 * log.atLevel(category.getLogLevel())
 *     .addKeyValue("exceptionCategory", category)
 *     .setCause(ex)
 *     .log("...");
 * </pre>
 */
public enum ExceptionClassifier {

    /** ConstraintViolation, MethodArgumentNotValid, MissingParameter */
    VALIDATION("VALIDATION"),

    /** BaseException subclasses: NotFoundException, ConflictException, etc. */
    BUSINESS("BUSINESS"),

    /** AccessDenied, Authentication, JWT errors */
    SECURITY("SECURITY"),

    /** DataAccessException, OptimisticLock, ConstraintViolation */
    DATABASE("DATABASE"),

    /** IOException, Timeout, CircuitBreaker, Outbox errors */
    INFRASTRUCTURE("INFRASTRUCTURE"),

    /** Everything else */
    UNEXPECTED("UNEXPECTED");

    private final String label;

    ExceptionClassifier(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    @Override
    public String toString() {
        return label;
    }

    /**
     * Classifies an exception into a category.
     */
    public static ExceptionClassifier classify(Throwable ex) {
        if (ex == null) return UNEXPECTED;

        // Validation
        if (ex instanceof org.springframework.validation.BindException
            || ex instanceof org.springframework.web.bind.MethodArgumentNotValidException
            || ex instanceof org.springframework.web.method.annotation.MethodArgumentTypeMismatchException
            || ex instanceof jakarta.validation.ConstraintViolationException) {
            return VALIDATION;
        }

        // Security
        if (ex instanceof AccessDeniedException
            || ex instanceof AuthenticationException
            || ex instanceof ru.ildar.schoolpoint.auth.security.JwtAuthenticationException
            || ex instanceof ru.ildar.schoolpoint.common.exception.UnauthorizedException
            || ex instanceof ru.ildar.schoolpoint.common.exception.ForbiddenException) {
            return SECURITY;
        }

        // Business
        if (ex instanceof ru.ildar.schoolpoint.common.exception.BaseException) {
            return BUSINESS;
        }

        // Database
        if (ex instanceof DataAccessException
            || ex instanceof org.springframework.orm.ObjectOptimisticLockingFailureException
            || ex instanceof ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException) {
            return DATABASE;
        }

        // Infrastructure
        if (ex instanceof java.io.IOException
            || ex instanceof java.util.concurrent.TimeoutException
            || ex instanceof ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxSerializationException) {
            return INFRASTRUCTURE;
        }

        return UNEXPECTED;
    }
}
