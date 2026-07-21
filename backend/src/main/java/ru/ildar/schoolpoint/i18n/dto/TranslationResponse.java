package ru.ildar.schoolpoint.i18n.dto;

import java.time.Instant;

public record TranslationResponse(
    Long id,
    String translationKey,
    String language,
    String value,
    Long createdBy,
    Long updatedBy,
    Instant createdAt,
    Instant updatedAt
) {
}
