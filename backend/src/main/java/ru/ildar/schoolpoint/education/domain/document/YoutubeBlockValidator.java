package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Валидатор YOUTUBE-блока (structural validation, RFC раздел 9).
 * <p>
 * Требует YouTube-URL и совпадающий с ним {@code videoId}; проверяет
 * {@code title}, {@code aspectRatio}, размеры и необязательные флаги.
 * Нормализация (videoId, canonical URL, legacy startAt → startTime,
 * defaults) выполняется отдельно через {@link BlockNormalizer}.
 * {@code isPlaying} — runtime UI-состояние и структурно запрещён.
 */
public final class YoutubeBlockValidator implements BlockValidator {

    @Override
    public void validate(JsonNode data) {
        validate(data, true, true);
    }

    /**
     * Валидация YouTube-данных блока вопроса: у вопроса нет холстовых
     * width/height, а title может отсутствовать (fallback на videoId).
     */
    public void validateQuestionData(JsonNode data) {
        validate(data, false, false);
    }

    private void validate(JsonNode data, boolean requireTitle, boolean requireDimensions) {
        if (data == null || !data.isObject()) {
            throw new BlockValidationException("youtube data must be a JSON object");
        }
        if (data.has("isPlaying")) {
            throw new BlockValidationException("youtube isPlaying is runtime UI state and must not be persisted");
        }

        JsonNode url = data.get("url");
        if (url == null || !url.isTextual() || url.asText().isBlank()) {
            throw new BlockValidationException("youtube block requires a url");
        }
        String parsedVideoId = UrlPolicy.parseYoutubeVideoId(url.asText());

        JsonNode videoId = data.get("videoId");
        if (videoId == null || !videoId.isTextual() || videoId.asText().isBlank()) {
            throw new BlockValidationException("youtube block requires a non-empty videoId");
        }
        if (!parsedVideoId.equals(videoId.asText())) {
            throw new BlockValidationException("youtube videoId does not match url");
        }

        JsonNode title = data.get("title");
        if (requireTitle) {
            if (title == null || !title.isTextual() || title.asText().isBlank()) {
                throw new BlockValidationException("youtube block requires a title");
            }
        } else if (title != null && !title.isNull()
                && (!title.isTextual() || title.asText().isBlank())) {
            throw new BlockValidationException("youtube title must be a non-blank string when present");
        }

        JsonNode aspectRatio = data.get("aspectRatio");
        if (aspectRatio == null || !aspectRatio.isTextual()
                || (!"16:9".equals(aspectRatio.asText()) && !"9:16".equals(aspectRatio.asText()))) {
            throw new BlockValidationException("youtube aspectRatio must be 16:9 or 9:16");
        }

        if (requireDimensions) {
            validateRequiredPositiveNumber(data, "width");
            validateRequiredPositiveNumber(data, "height");
        } else {
            validateOptionalPositiveNumber(data, "width");
            validateOptionalPositiveNumber(data, "height");
        }

        JsonNode startTime = data.get("startTime");
        if (startTime != null && !startTime.isNull()) {
            if (!startTime.isNumber() || !Double.isFinite(startTime.asDouble())
                    || startTime.asDouble() < 0) {
                throw new BlockValidationException("youtube startTime must be a non-negative number of seconds");
            }
        }

        validateOptionalBoolean(data, "controls");
        validateOptionalBoolean(data, "allowFullscreen");
        validateOptionalBoolean(data, "embeddable");
    }

    private static void validateRequiredPositiveNumber(JsonNode data, String field) {
        JsonNode value = data.get(field);
        if (value == null || !value.isNumber() || !Double.isFinite(value.asDouble())
                || value.asDouble() <= 0) {
            throw new BlockValidationException("youtube " + field + " must be a positive number");
        }
    }

    private static void validateOptionalPositiveNumber(JsonNode data, String field) {
        JsonNode value = data.get(field);
        if (value == null || value.isNull()) {
            return;
        }
        if (!value.isNumber() || !Double.isFinite(value.asDouble()) || value.asDouble() <= 0) {
            throw new BlockValidationException("youtube " + field + " must be a positive number");
        }
    }

    private static void validateOptionalBoolean(JsonNode data, String field) {
        JsonNode value = data.get(field);
        if (value != null && !value.isNull() && !value.isBoolean()) {
            throw new BlockValidationException("youtube " + field + " must be a boolean");
        }
    }
}
