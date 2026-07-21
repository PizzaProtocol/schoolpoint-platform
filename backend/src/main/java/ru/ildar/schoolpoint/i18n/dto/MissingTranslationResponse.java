package ru.ildar.schoolpoint.i18n.dto;

public record MissingTranslationResponse(
    String translationKey,
    String defaultLanguageValue
) {
}
