package ru.ildar.schoolpoint.i18n.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.config.I18nProperties;
import ru.ildar.schoolpoint.i18n.dto.CoverageReportResponse;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class TranslationCoverageService {

    private final I18nTranslationRepository repository;
    private final I18nProperties i18nProperties;

    public TranslationCoverageService(I18nTranslationRepository repository,
                                       I18nProperties i18nProperties) {
        this.repository = repository;
        this.i18nProperties = i18nProperties;
    }

    public CoverageReportResponse getCoverageReport(String targetLanguage) {
        String defaultLang = i18nProperties.defaultLanguage().toUpperCase();
        List<String> supportedLangs = i18nProperties.supported().stream()
            .map(String::toUpperCase)
            .toList();

        List<I18nTranslationEntity> all = repository.findAll();

        Map<String, Set<String>> keysByLang = new HashMap<>();
        for (String lang : supportedLangs) {
            keysByLang.put(lang, new HashSet<>());
        }
        for (I18nTranslationEntity entity : all) {
            keysByLang.computeIfAbsent(entity.getLanguage(), k -> new HashSet<>())
                .add(entity.getTranslationKey());
        }

        Set<String> defaultKeys = keysByLang.getOrDefault(defaultLang, Collections.emptySet());
        int totalKeys = defaultKeys.size();

        List<CoverageReportResponse.LanguageCoverage> languages = new ArrayList<>();
        List<CoverageReportResponse.MissingKey> missingKeys = new ArrayList<>();

        for (String lang : supportedLangs) {
            Set<String> translated = keysByLang.getOrDefault(lang, Collections.emptySet());
            int translatedCount = translated.size();
            int missingCount = totalKeys - translatedCount;
            double coveragePercent = totalKeys > 0
                ? Math.round((double) translatedCount / totalKeys * 10000.0) / 100.0
                : 100.0;

            languages.add(new CoverageReportResponse.LanguageCoverage(
                lang, translatedCount, missingCount, coveragePercent));

            if ((targetLanguage == null || targetLanguage.equalsIgnoreCase(lang)) && !lang.equals(defaultLang)) {
                for (String key : defaultKeys) {
                    if (!translated.contains(key)) {
                        String defaultValue = repository
                            .findByTranslationKeyAndLanguage(key, defaultLang)
                            .map(I18nTranslationEntity::getValue)
                            .orElse(key);
                        missingKeys.add(new CoverageReportResponse.MissingKey(key, lang, defaultValue));
                    }
                }
            }
        }

        return new CoverageReportResponse(defaultLang, totalKeys, languages, missingKeys);
    }
}
