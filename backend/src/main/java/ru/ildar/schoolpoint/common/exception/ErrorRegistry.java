package ru.ildar.schoolpoint.common.exception;

import jakarta.annotation.PostConstruct;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.OptimisticLockException;
import jakarta.validation.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.validation.BindException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.config.logging.ExceptionClassifier;
import ru.ildar.schoolpoint.config.logging.LogEvent;
import ru.ildar.schoolpoint.education.context.EducationSystemRequiredException;
import ru.ildar.schoolpoint.user.exception.AdministratorMissingException;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Component
public class ErrorRegistry {

    private static final String ERROR_BASE_URI = "https://schoolpoint.ru/errors/";

    private final Map<Class<?>, ErrorMapping> mappings = new LinkedHashMap<>();

    @PostConstruct
    void init() {
        // ======================== DATABASE ========================
        register(DataIntegrityViolationException.class,
            HttpStatus.CONFLICT, "conflict",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.dataIntegrityViolation", "Operation cannot be completed due to a data conflict",
            ExceptionClassifier.DATABASE);

        register(DuplicateKeyException.class,
            HttpStatus.CONFLICT, "conflict",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_CONFLICT,
            "error.duplicateKey", "A record with this value already exists",
            ExceptionClassifier.DATABASE);

        register(ObjectOptimisticLockingFailureException.class,
            HttpStatus.CONFLICT, "optimistic-lock",
            AuditEventType.OPERATION_FAILED, LogEvent.OPTIMISTIC_LOCK,
            "error.optimisticLock", "Resource was modified by another user. Please refresh and retry.",
            ExceptionClassifier.DATABASE);

        register(OptimisticLockingConflictException.class,
            HttpStatus.CONFLICT, "optimistic-lock",
            AuditEventType.OPERATION_FAILED, LogEvent.OPTIMISTIC_LOCK,
            "error.optimisticLock", "Resource was modified by another user. Please refresh and retry.",
            ExceptionClassifier.DATABASE);

        register(OptimisticLockException.class,
            HttpStatus.CONFLICT, "optimistic-lock",
            AuditEventType.OPERATION_FAILED, LogEvent.OPTIMISTIC_LOCK,
            "error.optimisticLock", "Resource was modified by another user. Please refresh and retry.",
            ExceptionClassifier.DATABASE);

        // ======================== VALIDATION ========================
        // GlobalExceptionHandler returns HTTP 400 for Bean Validation and body
        // deserialization errors (project contract, BE-3.2). Keep this registry in sync.
        register(ConstraintViolationException.class,
            HttpStatus.BAD_REQUEST, "validation",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.constraintViolation", "Required fields are not filled in correctly",
            ExceptionClassifier.VALIDATION);

        register(MethodArgumentNotValidException.class,
            HttpStatus.BAD_REQUEST, "validation",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.validation", "Validation failed",
            ExceptionClassifier.VALIDATION);

        register(BindException.class,
            HttpStatus.BAD_REQUEST, "validation",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.validation", "Validation failed",
            ExceptionClassifier.VALIDATION);

        register(HandlerMethodValidationException.class,
            HttpStatus.BAD_REQUEST, "validation",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.validation", "Validation failed",
            ExceptionClassifier.VALIDATION);

        register(HttpMessageNotReadableException.class,
            HttpStatus.BAD_REQUEST, "bad-request",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.badRequest", "Required request body is missing or invalid",
            ExceptionClassifier.VALIDATION);

        register(MissingServletRequestParameterException.class,
            HttpStatus.BAD_REQUEST, "bad-request",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.missingParameter", "Required request parameter is missing",
            ExceptionClassifier.VALIDATION);

        register(MethodArgumentTypeMismatchException.class,
            HttpStatus.BAD_REQUEST, "bad-request",
            AuditEventType.OPERATION_FAILED, LogEvent.VALIDATION_ERROR,
            "error.typeMismatch", "Invalid parameter value",
            ExceptionClassifier.VALIDATION);

        // ======================== NOT FOUND ========================
        register(EntityNotFoundException.class,
            HttpStatus.NOT_FOUND, "not-found",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_NOT_FOUND,
            "error.entityNotFound", "Object not found",
            ExceptionClassifier.BUSINESS);

        register(NoResourceFoundException.class,
            HttpStatus.NOT_FOUND, "not-found",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_NOT_FOUND,
            "error.resourceNotFound", "Resource not found",
            ExceptionClassifier.BUSINESS);

        register(UsernameNotFoundException.class,
            HttpStatus.NOT_FOUND, "not-found",
            AuditEventType.LOGIN_FAILED, LogEvent.RESOURCE_NOT_FOUND,
            "error.usernameNotFound", "User not found",
            ExceptionClassifier.SECURITY);

        // ======================== SECURITY ========================
        register(AccessDeniedException.class,
            HttpStatus.FORBIDDEN, "access-denied",
            AuditEventType.OPERATION_FAILED, LogEvent.FORBIDDEN,
            "error.accessDenied", "Insufficient permissions to perform this operation",
            ExceptionClassifier.SECURITY);

        register(ForbiddenException.class,
            HttpStatus.FORBIDDEN, "access-denied",
            AuditEventType.OPERATION_FAILED, LogEvent.FORBIDDEN,
            "error.accessDenied", "Insufficient permissions to perform this operation",
            ExceptionClassifier.SECURITY);

        register(UnauthorizedException.class,
            HttpStatus.UNAUTHORIZED, "unauthorized",
            AuditEventType.LOGIN_FAILED, LogEvent.UNAUTHORIZED,
            "error.unauthorized", "Authentication required",
            ExceptionClassifier.SECURITY);

        // ======================== BUSINESS ========================
        register(BusinessException.class,
            HttpStatus.BAD_REQUEST, "business-error",
            AuditEventType.OPERATION_FAILED, LogEvent.BUSINESS_ERROR,
            "error.businessError", "Operation cannot be completed",
            ExceptionClassifier.BUSINESS);

        register(EducationSystemRequiredException.class,
            HttpStatus.BAD_REQUEST, "education-system-required",
            AuditEventType.OPERATION_FAILED, LogEvent.BUSINESS_ERROR,
            "error.educationSystemRequired", "Education system is required",
            ExceptionClassifier.BUSINESS);

        register(ConflictException.class,
            HttpStatus.CONFLICT, "conflict",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_CONFLICT,
            "error.conflict", "Resource conflict",
            ExceptionClassifier.BUSINESS);

        register(DuplicateException.class,
            HttpStatus.CONFLICT, "conflict",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_CONFLICT,
            "error.duplicate", "Duplicate record",
            ExceptionClassifier.BUSINESS);

        register(NotFoundException.class,
            HttpStatus.NOT_FOUND, "not-found",
            AuditEventType.OPERATION_FAILED, LogEvent.RESOURCE_NOT_FOUND,
            "error.entityNotFound", "Object not found",
            ExceptionClassifier.BUSINESS);

        // ======================== BAD REQUEST ========================
        register(IllegalArgumentException.class,
            HttpStatus.BAD_REQUEST, "bad-request",
            AuditEventType.OPERATION_FAILED, LogEvent.INVALID_ARGUMENT,
            "error.illegalArgument", "Invalid parameter value",
            ExceptionClassifier.BUSINESS);

        register(HttpRequestMethodNotSupportedException.class,
            HttpStatus.METHOD_NOT_ALLOWED, "method-not-allowed",
            AuditEventType.OPERATION_FAILED, LogEvent.METHOD_NOT_ALLOWED,
            "error.methodNotAllowed", "HTTP method is not supported for this endpoint",
            ExceptionClassifier.BUSINESS);

        register(RateLimitExceededException.class,
            HttpStatus.TOO_MANY_REQUESTS, "rate-limit",
            AuditEventType.OPERATION_FAILED, LogEvent.RATE_LIMIT_EXCEEDED,
            "error.rateLimit", "Too many requests. Please try again later.",
            ExceptionClassifier.INFRASTRUCTURE);

        register(CannotDeleteLastSystemAdminException.class,
            HttpStatus.CONFLICT, "cannot-delete-last-admin",
            AuditEventType.OPERATION_FAILED, LogEvent.BUSINESS_ERROR,
            "error.cannotDeleteLastAdmin", "Cannot delete the last SYSTEM_ADMIN account. The system must have at least one SYSTEM_ADMIN.",
            ExceptionClassifier.SECURITY);

        register(AdministratorMissingException.class,
            HttpStatus.INTERNAL_SERVER_ERROR, "admin-missing",
            AuditEventType.OPERATION_FAILED, LogEvent.SYSTEM_ERROR,
            "error.adminMissing", "System has no active administrators. Contact support.",
            ExceptionClassifier.SECURITY);
    }

    private void register(Class<? extends Throwable> clazz, HttpStatus status, String errorType,
                           AuditEventType auditEventType, LogEvent logEvent,
                           String messageKey, String defaultMessage, ExceptionClassifier category) {
        mappings.put(clazz, new ErrorMapping(
            clazz, status, ERROR_BASE_URI + errorType, auditEventType, logEvent,
            messageKey, defaultMessage, category
        ));
    }

    public Optional<ErrorMapping> findMapping(Throwable ex) {
        if (ex == null) return Optional.empty();

        Class<?> current = ex.getClass();

        ErrorMapping mapping = mappings.get(current);
        if (mapping != null) return Optional.of(mapping);

        for (Class<?> iface : current.getInterfaces()) {
            mapping = mappings.get(iface);
            if (mapping != null) return Optional.of(mapping);
        }

        current = current.getSuperclass();
        while (current != null && current != Throwable.class) {
            mapping = mappings.get(current);
            if (mapping != null) return Optional.of(mapping);

            for (Class<?> iface : current.getInterfaces()) {
                mapping = mappings.get(iface);
                if (mapping != null) return Optional.of(mapping);
            }
            current = current.getSuperclass();
        }

        return Optional.empty();
    }

    public ErrorMapping getDefaultMapping() {
        return new ErrorMapping(
            Exception.class, HttpStatus.INTERNAL_SERVER_ERROR, ERROR_BASE_URI + "internal-error",
            AuditEventType.OPERATION_FAILED, LogEvent.SYSTEM_ERROR,
            "error.internalError", "An unexpected error occurred", ExceptionClassifier.UNEXPECTED
        );
    }
}
