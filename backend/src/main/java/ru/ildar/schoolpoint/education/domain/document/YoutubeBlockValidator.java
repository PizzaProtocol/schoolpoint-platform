package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Валидатор YOUTUBE-блока (structural validation, RFC раздел 9).
 * <p>
 * Требует YouTube-URL; распознаёт watch/shorts/youtu.be/embed и проверяет
 * videoId. Нормализация (сохранение videoId в data) выполняется отдельно
 * через {@link BlockNormalizer}. Произвольные embed/iframe не поддерживаются.
 */
public final class YoutubeBlockValidator implements BlockValidator {

    @Override
    public void validate(JsonNode data) {
        JsonNode url = data.get("url");
        if (url == null || !url.isTextual() || url.asText().isBlank()) {
            throw new BlockValidationException("youtube block requires a url");
        }
        UrlPolicy.parseYoutubeVideoId(url.asText());
        JsonNode startAt = data.get("startAt");
        if (startAt != null && !startAt.isNull()) {
            if (!startAt.canConvertToInt()) {
                throw new BlockValidationException("youtube startAt must be an integer");
            }
            int seconds = startAt.asInt();
            if (seconds < 0 || seconds > DocumentLimits.MAX_YOUTUBE_START_AT) {
                throw new BlockValidationException(
                        "youtube startAt must be within 0.." + DocumentLimits.MAX_YOUTUBE_START_AT);
            }
        }
    }
}