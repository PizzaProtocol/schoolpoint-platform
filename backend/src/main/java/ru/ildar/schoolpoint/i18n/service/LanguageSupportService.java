package ru.ildar.schoolpoint.i18n.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.config.I18nProperties;
import ru.ildar.schoolpoint.i18n.exception.UnsupportedLanguageException;
import ru.ildar.schoolpoint.i18n.dto.LanguageInfoResponse;

import java.util.List;
import java.util.Locale;

@Service
public class LanguageSupportService {

    private final I18nProperties i18nProperties;

    public LanguageSupportService(I18nProperties i18nProperties) {
        this.i18nProperties = i18nProperties;
    }

    public LanguageInfo resolveLanguage(String language) {
        if (language == null || language.isBlank()) {
            return new LanguageInfo(defaultLanguageCode(), defaultLanguageCode());
        }
        String normalized = language.toUpperCase(Locale.ROOT);
        validateLanguage(normalized);
        return new LanguageInfo(normalized, normalized);
    }

    public LanguageInfo resolveLanguageFromRequest(LanguageInfo language) {
        if (language == null) {
            return resolveLanguage(null);
        }
        return language;
    }

    public void validateLanguage(String language) {
        for (String supported : i18nProperties.supported()) {
            if (supported.equalsIgnoreCase(language)) {
                return;
            }
        }
        throw new UnsupportedLanguageException(language);
    }

    public String defaultLanguageCode() {
        return i18nProperties.defaultLanguage().toUpperCase(Locale.ROOT);
    }

    public List<String> getSupportedLanguageCodes() {
        return i18nProperties.supported();
    }

    public List<LanguageInfoResponse> getSupportedLanguages() {
        String defaultLang = defaultLanguageCode();
        return i18nProperties.supported().stream()
                .map(lang -> new LanguageInfoResponse(lang.toUpperCase(Locale.ROOT),
                        lang.equalsIgnoreCase(defaultLang)))
                .toList();
    }

    public record LanguageInfo(String code, String displayCode) {
    }
}