package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.UUID;

/**
 * Валидатор EPUB-блока урока.
 * <p>
 * Тот же контракт, что JSON Schema {@code block-epub.json}: обязательный
 * {@code assetId} (UUID ссылки на FILE-asset с байтами книги), опциональные
 * {@code title} и авторская {@code initialEpubLocation}. PDF-поля
 * (fields/annotations/sourcePageIndices/pageCount) здесь не проверяются —
 * схема отклоняет их как неизвестные ({@code additionalProperties: false}).
 */
public final class EpubBlockValidator implements BlockValidator {

    @Override
    public void validate(JsonNode data) {
        JsonNode assetId = data.get("assetId");
        if (assetId == null || !assetId.isTextual() || assetId.asText().isBlank()) {
            throw new BlockValidationException("EPUB block requires an assetId");
        }
        if (!isUuid(assetId.asText())) {
            throw new BlockValidationException("EPUB block assetId must be a UUID");
        }
        assertMaxLength(data, "title", DocumentLimits.MAX_TITLE_LENGTH);
        assertMaxLength(data, "initialEpubLocation", DocumentLimits.MAX_EPUB_LOCATION_LENGTH);
    }

    private static boolean isUuid(String value) {
        try {
            UUID.fromString(value);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static void assertMaxLength(JsonNode data, String field, int limit) {
        JsonNode value = data.get(field);
        if (value != null && value.isTextual() && value.asText().length() > limit) {
            throw new BlockValidationException(field + " exceeds max length: " + limit);
        }
    }
}
