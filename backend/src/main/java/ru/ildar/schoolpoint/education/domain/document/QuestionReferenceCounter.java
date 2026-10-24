package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Подсчёт размещений вопросов ({@code QUESTION_REFERENCE}) в содержимом
 * рабочей копии урока (ADR-017).
 * <p>
 * Один блок верхнего уровня {@code content.blocks[]} с
 * {@code type = "QUESTION_REFERENCE"} = 1 единица. Повторное размещение
 * одного и того же вопроса даёт отдельную единицу. Блок учитывается, даже
 * если исходный вопрос/активность удалены из библиотеки — счётчик измеряет
 * содержимое редактора. Случайные упоминания {@code QUESTION_REFERENCE}
 * во вложенных произвольных данных не считаются.
 */
public final class QuestionReferenceCounter {

    public static final String BLOCK_TYPE = "QUESTION_REFERENCE";

    private QuestionReferenceCounter() {
    }

    public static long count(JsonNode content) {
        if (content == null) {
            return 0;
        }
        JsonNode blocks = content.path("blocks");
        if (!blocks.isArray()) {
            return 0;
        }
        long total = 0;
        for (JsonNode block : blocks) {
            if (BLOCK_TYPE.equals(block.path("type").asText(null))) {
                total++;
            }
        }
        return total;
    }
}
