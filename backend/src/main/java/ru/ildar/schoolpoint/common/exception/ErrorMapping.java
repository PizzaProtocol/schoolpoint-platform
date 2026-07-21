package ru.ildar.schoolpoint.common.exception;

import org.springframework.http.HttpStatus;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.config.logging.ExceptionClassifier;
import ru.ildar.schoolpoint.config.logging.LogEvent;

public record ErrorMapping(
    Class<? extends Throwable> exceptionClass,
    HttpStatus status,
    String errorType,
    AuditEventType auditEventType,
    LogEvent logEvent,
    String messageKey,
    String defaultMessage,
    ExceptionClassifier category
) {}
