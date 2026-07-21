package ru.ildar.schoolpoint.i18n.dto;

import java.util.List;

public record CoverageReportResponse(
    String defaultLanguage,
    int totalKeys,
    List<LanguageCoverage> languages,
    List<MissingKey> missingKeys
) {
    public record LanguageCoverage(
        String language,
        int translatedCount,
        int missingCount,
        double coveragePercent
    ) {}

    public record MissingKey(
        String translationKey,
        String language,
        String defaultValue
    ) {}
}
