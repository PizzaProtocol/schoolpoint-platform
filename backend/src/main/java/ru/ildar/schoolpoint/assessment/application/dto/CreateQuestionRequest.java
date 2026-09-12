package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

import java.util.List;
import java.util.UUID;

/**
 * Request to create a new question.
 *
 * <p>Question belongs to an {@code Exercise} (master content entity).
 * Hierarchy (subject/topic) is resolved from Exercise.topicId.
 *
 * @param questionType  тип вопроса (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT)
 * @param correctAnswer правильный ответ для SHORT_TEXT и NUMBER; должен быть null для choice-типов и INPUT
 * @param options       варианты ответа для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE; должен быть null/пуст для SHORT_TEXT, NUMBER и INPUT
 * @param content       структурированный контент (content + inputs) для INPUT; должен быть null для остальных типов
 * @param exerciseId    exercise, к которому принадлежит вопрос (обязательный)
 */
public record CreateQuestionRequest(
        @NotBlank @Size(max = 255) String title,
        @NotBlank @Size(max = 5000) String questionText,
        @Size(max = 5000) String explanation,
        @NotNull QuestionType questionType,
        @Min(value = 1, message = "Сложность вопроса должна быть от 1 до 5")
        @Max(value = 5, message = "Сложность вопроса должна быть от 1 до 5")
        int difficultyLevel,
        @NotNull @Positive Integer points,
        Integer xpReward,
        @NotNull @Positive Long exerciseId,
        @Size(max = 50) List<UUID> tagIds,
        @Valid List<CreateOptionRequest> options,
        @Size(max = 500) String correctAnswer,
        @Valid InputQuestionContent content,
        AnswerFeedbackMode answerFeedbackMode
) {
}
