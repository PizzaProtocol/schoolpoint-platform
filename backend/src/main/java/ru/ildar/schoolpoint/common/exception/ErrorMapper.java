package ru.ildar.schoolpoint.common.exception;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.config.logging.ExceptionClassifier;
import ru.ildar.schoolpoint.config.logging.LogEvent;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class ErrorMapper {

    private static final Pattern CONSTRAINT_PATTERN = Pattern.compile(
        "unique constraint \"(\\w+)\""
    );
    private static final Pattern TABLE_PATTERN = Pattern.compile(
        "on table \"(\\w+)\""
    );

    private static final Pattern FK_PATTERN = Pattern.compile(
        "foreign key constraint \"(\\w+)\""
    );

    private final ErrorRegistry registry;
    private final TranslationService translationService;

    public ErrorMapper(ErrorRegistry registry, TranslationService translationService) {
        this.registry = registry;
        this.translationService = translationService;
    }

    public ResolvedError resolve(Throwable ex) {
        ErrorMapping mapping = findMapping(ex);
        String userMessage = resolveMessage(ex, mapping);
        String detail = resolveDetail(ex);
        return new ResolvedError(mapping, userMessage, detail);
    }

    public String resolveMessage(Throwable ex) {
        ErrorMapping mapping = findMapping(ex);
        return resolveMessage(ex, mapping);
    }

    public AuditEventType resolveAuditEventType(Throwable ex) {
        return findMapping(ex).auditEventType();
    }

    private ErrorMapping findMapping(Throwable ex) {
        return registry.findMapping(ex).orElseGet(registry::getDefaultMapping);
    }

    private String resolveMessage(Throwable ex, ErrorMapping mapping) {
        String translated = translationService.translate(mapping.messageKey());
        if (translated != null && !translated.equals(mapping.messageKey())) {
            return translated;
        }
        return mapping.defaultMessage();
    }

    private String resolveDetail(Throwable ex) {
        if (ex instanceof DataIntegrityViolationException dive) {
            return parseConstraintDetail(dive);
        }
        if (ex instanceof BaseException be) {
            return be.getMessage();
        }
        String msg = ex.getMessage();
        return msg != null && !msg.isBlank() ? msg : null;
    }

    private String parseConstraintDetail(DataIntegrityViolationException ex) {
        String message = ex.getMessage();
        if (message == null) return null;

        Matcher constraintMatcher = CONSTRAINT_PATTERN.matcher(message);
        String constraintName = constraintMatcher.find() ? constraintMatcher.group(1) : null;

        Matcher tableMatcher = TABLE_PATTERN.matcher(message);
        String tableName = tableMatcher.find() ? tableMatcher.group(1) : null;

        if (message.contains("duplicate key") && constraintName != null) {
            String constraintKey = "error.constraint." + constraintName;
            String translated = translationService.translate(constraintKey);
            if (translated != null && !translated.equals(constraintKey)) {
                return translated;
            }
        }

        if (message.contains("foreign key") && constraintName != null) {
            String constraintKey = "error.constraint." + constraintName;
            String translated = translationService.translate(constraintKey);
            if (translated != null && !translated.equals(constraintKey)) {
                return translated;
            }
        }

        return null;
    }

    public record ResolvedError(
        ErrorMapping mapping,
        String userMessage,
        String detail
    ) {
        public HttpStatus status() { return mapping.status(); }
        public String errorType() { return mapping.errorType(); }
        public AuditEventType auditEventType() { return mapping.auditEventType(); }
        public LogEvent logEvent() { return mapping.logEvent(); }
        public String messageKey() { return mapping.messageKey(); }
        public ExceptionClassifier category() { return mapping.category(); }
    }
}
