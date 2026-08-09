package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Политика «содержательности» контента (R4 RFC).
 * <p>
 * Draft может быть пустым. Published обязан содержать как минимум один
 * meaningful блок: DIVIDER и блоки с пустым текстом/полями содержательными
 * не считаются.
 */
public final class MeaningfulContentPolicy {

    private MeaningfulContentPolicy() {
    }

    /**
     * Проверяет, что блок является «содержательным».
     *
     * @param block блок документа (объект с полями type/data)
     */
    public static boolean isMeaningful(JsonNode block) {
        String typeName = block.path("type").asText();
        BlockType type = BlockRegistry.lookupType(typeName);
        if (type == null) {
            return false;
        }
        BlockDefinition definition = BlockRegistry.definition(type);
        if (!definition.meaningful()) {
            return false;
        }
        JsonNode data = block.get("data");
        if (data == null || !data.isObject()) {
            return false;
        }
        return switch (type) {
            case TEXT, HEADING, QUOTE, CALLOUT -> TextAstValidator.containsNonBlankText(data);
            case MATH -> nonBlank(data.get("latex"));
            case YOUTUBE -> nonBlank(data.get("url")) || nonBlank(data.get("videoId"));
            case IMAGE, FILE -> data.hasNonNull("assetId") && !data.get("assetId").asText().isBlank();
            default -> true;
        };
    }

    private static boolean nonBlank(JsonNode value) {
        return value != null && value.isTextual() && !value.asText().isBlank();
    }
}