package ru.ildar.schoolpoint.i18n.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class MissingTranslationLogger {

    private static final Logger log = LoggerFactory.getLogger("i18n.missing");

    public void warn(String translationKey, String language) {
        log.warn("Missing translation | Key: {} | Language: {}", translationKey, language);
    }

    public void warn(String translationKey, String language, String entityHint) {
        log.warn("Missing translation | Key: {} | Language: {} | Entity: {}",
                translationKey, language, entityHint);
    }

    public void warn(String translationKey, String language, String entityHint, Exception cause) {
        log.warn("Missing translation | Key: {} | Language: {} | Entity: {}",
                translationKey, language, entityHint, cause);
    }
}
