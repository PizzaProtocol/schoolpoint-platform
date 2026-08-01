package ru.ildar.schoolpoint.common.exception;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.web.bind.annotation.*;

import org.springframework.web.bind.MethodArgumentNotValidException;

import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;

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

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidationException(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(err -> err.getDefaultMessage())
                .orElse("Validation error");
        log.error("Validation error: {}", message);
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(new ErrorResponse(message, "VALIDATION_ERROR"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnknown(Exception ex) {
        log.error("Unexpected error occurred", ex);

        return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ErrorResponse("Internal server error", "INTERNAL_ERROR"));
    }
}
