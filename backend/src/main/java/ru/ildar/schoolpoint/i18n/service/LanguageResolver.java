package ru.ildar.schoolpoint.i18n.service;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import ru.ildar.schoolpoint.config.I18nProperties;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

@Component
public class LanguageResolver {

    private static final Language FALLBACK_LANGUAGE = Language.EN;
    private static final List<String> SUPPORTED_TAGS = Arrays.stream(Language.values())
        .map(Enum::name)
        .toList();

    private final UserPreferenceRepository userPreferenceRepository;
    private final I18nProperties i18nProperties;

    public LanguageResolver(UserPreferenceRepository userPreferenceRepository,
                            I18nProperties i18nProperties) {
        this.userPreferenceRepository = userPreferenceRepository;
        this.i18nProperties = i18nProperties;
    }

    public Language resolve(Long userId) {
        if (userId != null) {
            var preference = userPreferenceRepository.findByUserId(userId);
            if (preference.isPresent()) {
                return preference.get().getLanguage();
            }
        }
        return resolveFromAcceptLanguage();
    }

    public Language resolve() {
        return resolveFromAcceptLanguage();
    }

    private Language resolveFromAcceptLanguage() {
        HttpServletRequest request = getCurrentRequest();
        if (request != null) {
            String acceptLanguage = request.getHeader("Accept-Language");
            if (acceptLanguage != null && !acceptLanguage.isBlank()) {
                List<Locale.LanguageRange> ranges = Locale.LanguageRange.parse(acceptLanguage);
                if (!ranges.isEmpty()) {
                    String tag = ranges.getFirst().getRange().split("-")[0].toUpperCase();
                    if (SUPPORTED_TAGS.contains(tag)) {
                        return Language.valueOf(tag);
                    }
                }
            }
        }
        return resolveFromConfig();
    }

    private Language resolveFromConfig() {
        String defaultLang = i18nProperties.defaultLanguage().toUpperCase();
        try {
            return Language.valueOf(defaultLang);
        } catch (IllegalArgumentException e) {
            return FALLBACK_LANGUAGE;
        }
    }

    private static HttpServletRequest getCurrentRequest() {
        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attrs != null) {
            return attrs.getRequest();
        }
        return null;
    }
}
