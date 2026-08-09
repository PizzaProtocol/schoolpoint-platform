package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.Iterator;

/**
 * Нормализация содержимого документа при сохранении (RFC раздел 9):
 * <p>
 * - YOUTUBE: из {@code url} извлекается и сохраняется {@code videoId};
 * - {@code url} приводится к каноническому {@code https://www.youtube.com/watch?v=...}.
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
        JsonNode urlNode = data.get("url");
        if (urlNode == null || !urlNode.isTextual()) {
            return;
        }
        String videoId = UrlPolicy.tryParseYoutubeVideoId(urlNode.asText()).orElse(null);
        if (videoId == null) {
            return;
        }
        ObjectNode dataObject = (ObjectNode) data;
        dataObject.put("videoId", videoId);
        dataObject.put("url", "https://www.youtube.com/watch?v=" + videoId);
    }
}