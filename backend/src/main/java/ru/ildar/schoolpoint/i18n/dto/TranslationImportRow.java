package ru.ildar.schoolpoint.i18n.dto;

import jakarta.validation.constraints.NotBlank;

public record TranslationImportRow(
    @NotBlank String translationKey,
    @NotBlank String language,
    @NotBlank String value
) {
}
