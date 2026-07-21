package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.Arrays;
import java.util.stream.Collectors;

@Service
public class AuditEventNameResolver {

    private static final Logger log = LoggerFactory.getLogger(AuditEventNameResolver.class);

    private final TranslationService translationService;

    public AuditEventNameResolver(TranslationService translationService) {
        this.translationService = translationService;
    }

    public String resolveDisplayName(AuditEventType eventType) {
        if (eventType == null) return "";

        String key = "auditEvent." + eventType.name();
        String translated = translationService.translate(key);
        if (translated != null && !translated.equals(key)) {
            return translated;
        }

        String humanized = humanize(eventType.name());
        log.warn("AUDIT_I18N_MISSING key={} falling back to '{}'", key, humanized);
        return humanized;
    }

    public static String resolveResultDisplay(AuditResult result) {
        return result != null ? result.name() : "";
    }

    private static String humanize(String name) {
        return Arrays.stream(name.split("_"))
            .map(word -> word.isEmpty() ? word : Character.toUpperCase(word.charAt(0)) + word.substring(1).toLowerCase())
            .collect(Collectors.joining(" "));
    }
}
