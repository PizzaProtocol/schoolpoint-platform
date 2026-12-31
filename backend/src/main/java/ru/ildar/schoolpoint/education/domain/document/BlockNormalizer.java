package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Iterator;
import java.util.OptionalDouble;

/**
 * Нормализация содержимого документа при сохранении (RFC раздел 9):
 * <p>
 * - YOUTUBE: из {@code url} извлекается и сохраняется {@code videoId};
 * - {@code url} приводится к каноническому {@code https://www.youtube.com/watch?v=...}.
 * - {@code startTime} приоритетнее legacy {@code startAt}; при отсутствии
 *   обоих таймкод {@code t}/{@code start} извлекается из URL до канонизации;
 * - отсутствующие title/aspectRatio/width/height/флаги получают defaults;
 * - runtime {@code isPlaying} удаляется и никогда не сохраняется.
 * <p>
 * Чистая функция: принимает документ и возвращает нормализованную копию;
 * контент документа в БД всегда хранится в нормализованном виде.
 */
public final class BlockNormalizer {

    private BlockNormalizer() {
    }

    /**
     * Нормализует документ целиком (мутирует копию блоков).
     */
    public static void normalize(JsonNode document) {
        JsonNode blocks = document.get("blocks");
        if (blocks == null || !blocks.isArray()) {
            return;
        }
        Iterator<JsonNode> it = blocks.elements();
        while (it.hasNext()) {
            JsonNode block = it.next();
            normalizeBlock(block);
        }
    }

    private static void normalizeBlock(JsonNode block) {
        String type = block.path("type").asText();
        if (!BlockType.YOUTUBE.name().equalsIgnoreCase(type)) {
            return;
        }
        JsonNode data = block.get("data");
        if (data == null || !data.isObject()) {
            return;
        }
        ObjectNode dataObject = (ObjectNode) data;
        // Runtime playback state is never part of the lesson document.
        dataObject.remove("isPlaying");

        JsonNode urlNode = data.get("url");
        if (urlNode == null || !urlNode.isTextual()) {
            return;
        }
        String rawUrl = urlNode.asText();
        String videoId = UrlPolicy.tryParseYoutubeVideoId(rawUrl).orElse(null);
        if (videoId == null) {
            return;
        }

        String detectedAspectRatio = UrlPolicy.detectYoutubeAspectRatio(rawUrl);
        // Legacy documents may predate the required videoId. Fill only a
        // missing field: an explicitly blank/mismatched value must reach
        // validation and be rejected instead of being silently repaired.
        JsonNode existingVideoId = dataObject.get("videoId");
        if (existingVideoId == null || existingVideoId.isNull()) {
            dataObject.put("videoId", videoId);
        }
        dataObject.put("url", "https://www.youtube.com/watch?v=" + videoId);

        JsonNode title = dataObject.get("title");
        if (title == null || title.isNull()) {
            dataObject.put("title", videoId);
        }

        JsonNode aspectRatio = dataObject.get("aspectRatio");
        if (aspectRatio == null || aspectRatio.isNull()) {
            dataObject.put("aspectRatio", detectedAspectRatio);
        }

        // startTime is canonical and wins over the legacy startAt alias.
        // Only when neither field is present do we preserve the URL timecode
        // before the URL is replaced by its canonical watch form.
        JsonNode startTime = dataObject.get("startTime");
        if (startTime == null || startTime.isNull()) {
            JsonNode startAt = dataObject.get("startAt");
            if (startAt != null && startAt.isNumber()) {
                dataObject.set("startTime", startAt);
            } else {
                OptionalDouble urlStart = UrlPolicy.tryExtractYoutubeStartTime(rawUrl);
                if (urlStart.isPresent()) {
                    dataObject.put("startTime", urlStart.getAsDouble());
                }
            }
        }
        dataObject.remove("startAt");

        String effectiveAspectRatio = dataObject.path("aspectRatio").isTextual()
                && "9:16".equals(dataObject.path("aspectRatio").asText())
                ? "9:16"
                : "16:9";
        if (!dataObject.hasNonNull("width")) {
            dataObject.put("width", "9:16".equals(effectiveAspectRatio) ? 360 : 640);
        }
        if (!dataObject.hasNonNull("height")) {
            dataObject.put("height", "9:16".equals(effectiveAspectRatio) ? 640 : 360);
        }
        if (!dataObject.hasNonNull("controls")) {
            dataObject.put("controls", true);
        }
        if (!dataObject.hasNonNull("allowFullscreen")) {
            dataObject.put("allowFullscreen", true);
        }
    }
}
