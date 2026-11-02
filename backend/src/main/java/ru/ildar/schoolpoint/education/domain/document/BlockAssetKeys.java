package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;

/**
 * Извлечение ссылок на asset'ы из документа (RFC: IMAGE/FILE/AUDIO/PDF/EPUB — {@code data.assetId}).
 * <p>
 * Используется validation media-ссылок LessonDocument, чтобы запретить документу
 * ссылаться на файлы, загруженные в другой урок (cross-lesson access), и на
 * активы несоответствующего типа (см. {@link BlockAssetTypes}).
 */
import com.fasterxml.jackson.databind.ObjectMapper;

public final class BlockAssetKeys {

    private BlockAssetKeys() {
    }

    public static List<String> extract(JsonNode content) {
        List<String> keys = new ArrayList<>();
        for (BlockAssetReference reference : extractTyped(content)) {
            keys.add(reference.storageKey());
        }
        return keys;
    }

    /**
     * Типизированное извлечение ссылок (Phase 5.2): сохраняет связь
     * {@code BlockType → storageKey} для последующей проверки соответствия
     * {@code MediaAsset.assetType}. Включает только блоки с mapping в
     * {@link BlockAssetTypes} (IMAGE/FILE/PDF/EPUB/AUDIO); остальные блоки
     * пропускаются. Порядок — порядок блоков в документе; дубликаты
     * сохраняются (дедупликация — задача batch-загрузки при validation).
     */
    public static List<BlockAssetReference> extractTyped(JsonNode content) {
        List<BlockAssetReference> references = new ArrayList<>();
        JsonNode blocks = content.path("blocks");
        if (!blocks.isArray()) {
            return references;
        }
        for (JsonNode block : blocks) {
            BlockType type = BlockRegistry.lookupType(block.path("type").asText());
            if (type == null || BlockAssetTypes.expectedFor(type).isEmpty()) {
                continue;
            }
            String key = block.path("data").path("assetId").asText();
            if (key != null && !key.isBlank()) {
                references.add(new BlockAssetReference(type, key));
            }
        }
        return references;
    }
}