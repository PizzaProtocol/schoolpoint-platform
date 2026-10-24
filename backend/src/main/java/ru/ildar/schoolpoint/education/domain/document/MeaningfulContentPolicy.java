package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Политика «содержательности» контента (R4 RFC).
 * <p>
 * Draft может быть пустым. Published обязан содержать хотя бы один meaningful
 * блок. Meaningful определяется только явными semantic rules; необработанные
 * типы считаются не содержательными (fail-closed), даже если зарегистрированы
 * с {@code meaningful=true}. Новая семантика блока добавляется только явным case.
 * <p>
 * Policy отвечает только за semantic вопрос «есть ли содержательное
 * содержимое» и не выполняет structural validation (структуру проверяют
 * JSON Schema и Java-валидаторы блоков до вызова этой политики); при прямом
 * вызове с malformed JSON она обязана вернуть {@code false}, а не бросать
 * исключение.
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
        if (block == null || !block.isObject()) {
            return false;
        }
        JsonNode typeNode = block.get("type");
        if (typeNode == null || !typeNode.isTextual()) {
            return false;
        }
        String typeName = typeNode.asText();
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
            case IMAGE, FILE, AUDIO -> data.hasNonNull("assetId") && !data.get("assetId").asText().isBlank();
            // PDF/EPUB содержательны при наличии ссылки на asset — как IMAGE/FILE/AUDIO.
            // Постраничное авторское состояние PDF (fields/annotations) на meaningful
            // не влияет: пустой PDF-документ без аннотаций уже является контентом.
            // У EPUB авторского состояния в документе нет вовсе (только assetId
            // + title + initialEpubLocation; прогресс чтения — в lesson_editor_state).
            case PDF, EPUB -> data.hasNonNull("assetId") && !data.get("assetId").asText().isBlank();
            case DRAWING -> hasMeaningfulDrawing(data);
            case ACTIVITY_REFERENCE -> hasMeaningfulActivityReference(data);
            case QUESTION_REFERENCE -> hasMeaningfulQuestionReference(data);
            default -> false;
        };
    }

    /**
     * DRAWING содержателен, только если есть штрих минимум с двумя точками:
     * пустой рисунок, пустой штрих и штрих из одной точки не считаются.
     * <p>
     * Malformed штрихи (null/не object) пропускаются: при прямом вызове
     * политики они не должны приводить к unexpected runtime exception,
     * а в production-pipeline structural validation (DrawingBlockValidator)
     * выполняется до этой политики.
     */
    private static boolean hasMeaningfulDrawing(JsonNode data) {
        JsonNode strokes = data.get("strokes");
        if (strokes == null || !strokes.isArray()) {
            return false;
        }
        for (JsonNode stroke : strokes) {
            if (stroke == null || !stroke.isObject()) {
                continue;
            }
            JsonNode points = stroke.get("points");
            if (points != null && points.isArray() && points.size() >= 2) {
                return true;
            }
        }
        return false;
    }

    /**
     * ACTIVITY_REFERENCE содержиттелен, если activityId — положительное целое число.
     */
    private static boolean hasMeaningfulActivityReference(JsonNode data) {
        JsonNode activityId = data.get("activityId");
        return activityId != null && activityId.isIntegralNumber() && activityId.asInt() >= 1;
    }

    /**
     * QUESTION_REFERENCE содержиттелен, если activityId >= 1 и questionId непуст.
     */
    private static boolean hasMeaningfulQuestionReference(JsonNode data) {
        JsonNode activityId = data.get("activityId");
        JsonNode questionId = data.get("questionId");
        return activityId != null && activityId.isIntegralNumber() && activityId.asInt() >= 1
                && questionId != null && questionId.isTextual() && !questionId.asText().isBlank();
    }

    private static boolean nonBlank(JsonNode value) {
        return value != null && value.isTextual() && !value.asText().isBlank();
    }
}