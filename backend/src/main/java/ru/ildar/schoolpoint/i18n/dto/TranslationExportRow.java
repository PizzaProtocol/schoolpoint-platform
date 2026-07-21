package ru.ildar.schoolpoint.i18n.dto;

public record TranslationExportRow(
    String translationKey,
    String language,
    String value
) {
}
