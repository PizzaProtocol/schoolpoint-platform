package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

/**
 * Запрос на проверку INPUT-вопроса.
 *
 * <p>Ключи {@code answers} должны точно совпадать с идентификаторами полей вопроса
 * (лишний или пропущенный id → 400).
 *
 * @param questionVersionId версия вопроса, выданная студенту через student-представление
 * @param answers           ответы по каждому полю, например {@code {"input_1": "2"}}
 */
public record SubmitInputAnswerRequest(
        @NotNull UUID questionVersionId,
        @NotNull @NotEmpty Map<String, String> answers
) {
}
