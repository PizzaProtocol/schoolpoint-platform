package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

import java.util.List;
import java.util.UUID;

/**
 * Запрос на создание вопроса.
 *
 * <p>Вопрос принадлежит {@code Exercise} (мастер-контент); иерархия (subject/topic) резолвится из Exercise.topicId.
 *
 * @param title заголовок вопроса
 * @param questionText текст вопроса
 * @param explanation пояснение к вопросу
 * @param questionType тип вопроса (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT, FILL_GAPS, SENTENCE_BUILDER и др.)
 * @param difficultyLevel уровень сложности (1..5)
 * @param points баллы за вопрос
 * @param xpReward награда XP
 * @param exerciseId exercise, к которому принадлежит вопрос (обязательный)
 * @param tagIds список тегов
 * @param options варианты ответов для choice-типов (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE); должен быть null или пуст для SHORT_TEXT, NUMBER, INPUT, FILL_GAPS, SENTENCE_BUILDER
 * @param correctAnswer скалярный правильный ответ для SHORT_TEXT, NUMBER, EXPRESSION, FILL_IN_BLANKS; должен быть null для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, INPUT, FILL_GAPS и SENTENCE_BUILDER (для SENTENCE_BUILDER правильный ответ инкапсулирован внутри sentenceBuilderContent)
 * @param content структурированный контент для INPUT и FILL_GAPS; должен быть null для всех остальных типов, включая SENTENCE_BUILDER
 * @param sentenceBuilderContent структурированный контент для SENTENCE_BUILDER; должен быть null для всех остальных типов. Порядок токенов в списке является каноническим верным ответом; id каждого токена обязаны быть уникальными внутри вопроса. Необязательный presentationOrder задаёт только порядок показа ученику и не участвует в проверке
 * @param answerFeedbackMode режим обратной связи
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
        @Valid SentenceBuilderContent sentenceBuilderContent,
        AnswerFeedbackMode answerFeedbackMode
) {
}
