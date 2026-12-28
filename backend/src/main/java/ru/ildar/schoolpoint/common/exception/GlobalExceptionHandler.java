package ru.ildar.schoolpoint.common.exception;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import ru.ildar.schoolpoint.common.exception.StorageConflictException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.common.detector.DetectorProxyException;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;

import java.util.List;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final ErrorCodeHttpStatusResolver errorCodeHttpStatusResolver;
    private final AuthorizationDiagnosticService diagnosticService;
    private final AuditFailureHandler auditFailureHandler;

    public GlobalExceptionHandler(ErrorCodeHttpStatusResolver errorCodeHttpStatusResolver,
                                  AuthorizationDiagnosticService diagnosticService,
                                  AuditFailureHandler auditFailureHandler) {
        this.errorCodeHttpStatusResolver = errorCodeHttpStatusResolver;
        this.diagnosticService = diagnosticService;
        this.auditFailureHandler = auditFailureHandler;
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDeniedException(AccessDeniedException ex) {
        log.warn("Access denied: {}", ex.getMessage());
        return ResponseEntity
                .status(errorCodeHttpStatusResolver.resolve(ex.getCode()))
                .body(new ErrorResponse(ex.getMessage(), ex.getCode()));
    }

    @ExceptionHandler(BaseException.class)
    public ResponseEntity<ErrorResponse> handleBaseException(BaseException ex) {
        log.error("Error occurred: {}", ex.getMessage(), ex);
        if (ex instanceof ResourceHasActiveChildrenException children) {
            return ResponseEntity
                    .status(errorCodeHttpStatusResolver.resolve(ex.getCode()))
                    .body(new ErrorResponse(ex.getMessage(), ex.getCode(),
                            children.getResource(), children.getChildResource()));
        }
        return ResponseEntity
                .status(errorCodeHttpStatusResolver.resolve(ex.getCode()))
                .body(new ErrorResponse(ex.getMessage(), ex.getCode()));
    }

    @ExceptionHandler(AuthorizationDeniedException.class)
    public ResponseEntity<?> handleAuthorizationDenied(AuthorizationDeniedException ex,
                                                       HttpServletRequest request) {
        auditFailureHandler.handleFailure(ex, request, AuditEventType.ACCESS_DENIED);
        diagnosticService.logDiagnostics(request);
        return ResponseEntity
                .status(HttpStatus.FORBIDDEN)
                .body(diagnosticService.buildResponse(request));
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(
            org.springframework.security.access.AccessDeniedException ex) {
        log.warn("Access denied: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.FORBIDDEN)
                .body(new ErrorResponse(ex.getMessage(), "access-denied"));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidationException(MethodArgumentNotValidException ex) {
        List<ErrorResponse.FieldError> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> new ErrorResponse.FieldError(err.getField(), err.getRejectedValue(), err.getDefaultMessage()))
                .toList();
        log.error("Validation failed: {}", errors);
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(errors));
    }

    @ExceptionHandler(BindException.class)
    public ResponseEntity<ErrorResponse> handleBindException(BindException ex) {
        List<ErrorResponse.FieldError> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> new ErrorResponse.FieldError(err.getField(), err.getRejectedValue(), err.getDefaultMessage()))
                .toList();
        log.error("Validation failed: {}", errors);
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(errors));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ErrorResponse> handleHandlerMethodValidation(HandlerMethodValidationException ex) {
        List<ErrorResponse.FieldError> errors = ex.getAllValidationResults().stream()
                .flatMap(result -> result.getResolvableErrors().stream()
                        .map(err -> new ErrorResponse.FieldError(
                                result.getMethodParameter().getParameterName(),
                                null,
                                err.getDefaultMessage())))
                .toList();
        log.error("Validation failed: {}", errors);
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(errors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponse> handleConstraintViolation(ConstraintViolationException ex) {
        List<ErrorResponse.FieldError> errors = ex.getConstraintViolations().stream()
                .map(v -> new ErrorResponse.FieldError(fieldName(v.getPropertyPath().toString()), v.getInvalidValue(), v.getMessage()))
                .toList();
        log.error("Validation failed: {}", errors);
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(errors));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleMessageNotReadable(HttpMessageNotReadableException ex) {
        log.error("Request body is not readable: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(extractDeserializationErrors(ex)));
    }

    /**
     * Извлекает ошибку конкретного поля из Jackson-исключения (например, строгий
     * десериализатор отверг строку/дробное/булево для integer-поля).
     * Для синтаксически некорректного JSON без привязки к полю возвращает пустой список.
     */
    private List<ErrorResponse.FieldError> extractDeserializationErrors(HttpMessageNotReadableException ex) {
        Throwable cause = ex.getCause();
        while (cause != null && !(cause instanceof JsonMappingException)) {
            cause = cause.getCause();
        }
        if (!(cause instanceof JsonMappingException mappingException)) {
            return List.of();
        }

        String field = mappingException.getPath().stream()
                .map(ref -> ref.getFieldName() != null ? ref.getFieldName() : "[" + ref.getIndex() + "]")
                .reduce((left, right) -> left + "." + right)
                .orElse("");
        if (field.isEmpty()) {
            return List.of();
        }

        return List.of(new ErrorResponse.FieldError(
                field, null, humanReadableDeserializationMessage(field, mappingException)));
    }

    /**
     * Формирует человекочитаемое сообщение об ошибке типа поля. Внутренние коды
     * Jackson (например, {@code VALUE_NUMBER_FLOAT}, {@code VALUE_STRING}) и имена
     * служебных классов в публичный ответ не попадают.
     */
    private String humanReadableDeserializationMessage(String field, JsonMappingException mappingException) {
        if (mappingException instanceof MismatchedInputException mismatched) {
            Class<?> targetType = mismatched.getTargetType();
            if (targetType == Integer.class || targetType == int.class
                    || targetType == Long.class || targetType == long.class) {
                return field + " must be an integer";
            }
        }
        return "Invalid value for field '" + field + "'";
    }

    @ExceptionHandler(OptimisticLockingConflictException.class)
    public ResponseEntity<ErrorResponse> handleOptimisticLocking(OptimisticLockingConflictException ex) {
        log.warn("Optimistic locking conflict: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.CONFLICT)
                .body(new ErrorResponse(ex.getMessage(), "optimistic-lock"));
    }

    @ExceptionHandler(DraftAlreadyExistsException.class)
    public ResponseEntity<ErrorResponse> handleDraftAlreadyExists(DraftAlreadyExistsException ex) {
        log.warn("Draft already exists for program: draftId={}", ex.getExistingDraftId());
        return ResponseEntity
                .status(errorCodeHttpStatusResolver.resolve(ex.getCode()))
                .body(new ErrorResponse(ex.getMessage(), ex.getCode(), ex.getExistingDraftId()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrityViolation(DataIntegrityViolationException ex) {
        log.warn("Data integrity violation: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.CONFLICT)
                .body(new ErrorResponse(
                        "Operation conflicts with existing data (unique constraint).",
                        "data-integrity"));
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handleObjectOptimisticLocking(ObjectOptimisticLockingFailureException ex) {
        log.warn("Optimistic locking failure at flush: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.CONFLICT)
                .body(new ErrorResponse("Resource was modified by another user. Please refresh and retry.",
                        "optimistic-lock"));
    }

    @ExceptionHandler(DetectorProxyException.class)
    public ResponseEntity<ErrorResponse> handleDetectorProxy(DetectorProxyException ex) {
        log.warn("Detector proxy error: status={}, code={}", ex.getStatus().value(), ex.getCode());
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(ex.getStatus());
        if (ex.getRetryAfterSeconds() != null) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getRetryAfterSeconds()));
        }
        return builder.body(new ErrorResponse(ex.getMessage(), ex.getCode()));
    }

    @ExceptionHandler(RateLimitExceededException.class)
    public ResponseEntity<ErrorResponse> handleRateLimit(RateLimitExceededException ex) {
        log.warn("Rate limit exceeded: {}", ex.getMessage());
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS);
        if (ex.getRetryAfterSeconds() > 0) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getRetryAfterSeconds()));
        }
        return builder.body(new ErrorResponse(ex.getMessage(), "RATE_LIMITED"));
    }

    @ExceptionHandler(StorageConflictException.class)
    public ResponseEntity<ErrorResponse> handleConflict(StorageConflictException ex) {
        log.warn("Conflict: {} (code={})", ex.getMessage(), ex.getCode());
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ErrorResponse(ex.getMessage(), ex.getCode(), null, null, null, null, ex.getDetails()));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResourceFound(NoResourceFoundException ex) {
        log.warn("Resource not found: {}", ex.getMessage());
        return ResponseEntity
                .status(HttpStatus.NOT_FOUND)
                .body(new ErrorResponse("Resource not found", "NOT_FOUND"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnknown(Exception ex) {
        log.error("Unexpected error occurred", ex);

        return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ErrorResponse("Internal server error", "INTERNAL_ERROR"));
    }

    private String fieldName(String propertyPath) {
        int lastDot = propertyPath.lastIndexOf('.');
        return lastDot >= 0 ? propertyPath.substring(lastDot + 1) : propertyPath;
    }
}
