package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Маскировка чувствительных данных в полях аудита.
 *
 * <p>Автоматически обнаруживает и маскирует поля, содержащие
 * пароли, токены, секреты и другие sensitive данные
 * перед сохранением в аудит.
 */
@Service
public class SensitiveDataMasker {

    private static final String MASK = "********";

    private static final Set<String> SENSITIVE_FIELDS = Set.of(
        "password", "passwordHash", "jwt", "accessToken", "refreshToken",
        "apiKey", "api_key", "smtpPassword", "smtp_password",
        "secret", "clientSecret", "client_secret", "mfaSecret",
        "mfa_secret", "token", "oauthToken", "oauth_token",
        "totpSecret", "totp_secret", "privateKey", "private_key"
    );

    private static final Set<Pattern> SENSITIVE_PATTERNS = Set.of(
        Pattern.compile("(?i).*(password|secret|token|key|jwt).*"),
        Pattern.compile("^[A-Za-z0-9+/]{40,}={0,2}$"),
        Pattern.compile("^eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$")
    );

    public ContentDetails mask(ContentDetails details) {
        if (details == null || details.changes() == null || details.changes().isEmpty()) {
            return details;
        }

        List<ContentDetails.FieldChange> masked = details.changes().stream()
            .map(this::maskField)
            .toList();

        return new ContentDetails(
            details.schema(),
            details.entityType(),
            details.entityId(),
            details.entityName(),
            details.action(),
            masked,
            details.entitySnapshot()
        );
    }

    private ContentDetails.FieldChange maskField(ContentDetails.FieldChange change) {
        if (isSensitive(change.field())) {
            return new ContentDetails.FieldChange(
                change.field(),
                maskValue(change.oldValue()),
                maskValue(change.newValue())
            );
        }
        return change;
    }

    private boolean isSensitive(String fieldName) {
        if (fieldName == null) return false;
        String lower = fieldName.toLowerCase();

        if (SENSITIVE_FIELDS.contains(lower)) return true;

        return SENSITIVE_PATTERNS.stream().anyMatch(p -> p.matcher(lower).matches());
    }

    private static Object maskValue(Object value) {
        if (value == null) return null;
        return MASK;
    }
}
