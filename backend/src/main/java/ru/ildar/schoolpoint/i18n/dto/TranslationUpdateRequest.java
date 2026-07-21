package ru.ildar.schoolpoint.i18n.dto;

import jakarta.validation.constraints.NotBlank;

public record TranslationUpdateRequest(
    @NotBlank String value
) {
}
