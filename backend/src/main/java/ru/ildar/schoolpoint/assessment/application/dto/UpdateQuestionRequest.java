package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

import java.util.List;
import java.util.UUID;

/**
 * @param questionType  тип вопроса (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT)
 * @param correctAnswer правильный ответ для SHORT_TEXT и NUMBER; должен быть null для choice-типов и INPUT
 * @param options       варианты ответа для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE; должен быть null/пуст для SHORT_TEXT, NUMBER и INPUT
 * @param content       структурированный контент (content + inputs) для INPUT; должен быть null для остальных типов
 */
public record UpdateQuestionRequest(
        @NotBlank @Size(max = 255) String title,
        @NotBlank @Size(max = 5000) String questionText,
        @Size(max = 5000) String explanation,
        @NotNull QuestionType questionType,
        @Positive int difficultyLevel,
        @NotNull @Positive Integer points,
        Integer xpReward,
        Long subjectId,
        Long topicId,
        Long chapterId,
        List<UUID> tagIds,
        @NotNull @Valid List<UpdateOptionRequest> options,
        @Size(max = 500) String correctAnswer,
        @Valid InputQuestionContent content,
        @PositiveOrZero long expectedVersion
) {
}
