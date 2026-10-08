package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

/**
 * Извлечение ссылок на asset'ы из документа (RFC: IMAGE/FILE/AUDIO/PDF — {@code data.assetId}).
 * <p>
 * Используется {@code MediaAssetOwnershipGuard}, чтобы запретить документу
 * ссылаться на файлы, загруженные в другой урок (cross-lesson access).
 */
public final class BlockAssetKeys {

    private BlockAssetKeys() {
    }

    public static List<String> extract(JsonNode content) {
        List<String> keys = new ArrayList<>();
        JsonNode blocks = content.path("blocks");
        if (!blocks.isArray()) {
            return keys;
        }
        for (JsonNode block : blocks) {
            BlockType type = BlockRegistry.lookupType(block.path("type").asText());
            if (type != BlockType.IMAGE && type != BlockType.FILE && type != BlockType.AUDIO
                    && type != BlockType.PDF) {
                continue;
            }
            String key = block.path("data").path("assetId").asText();
            if (key != null && !key.isBlank()) {
                keys.add(key);
            }
        }
        return keys;
    }
}