package ru.ildar.schoolpoint.question.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.question.entity.QuestionDifficulty;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;

import java.util.List;

/**
 * Legacy DTO для таблицы {@code questions}.
 * Делегирует тип вопроса авторитетному {@link QuestionType} из assessment.
 *
 * <p>Категории хранения (см. {@link QuestionType}):
 * <ul>
 *   <li>Choice-based (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE) — через {@code options}.</li>
 *   <li>Simple Value (SHORT_TEXT, NUMBER, EXPRESSION, FILL_IN_BLANKS) — через {@code correctAnswer}.</li>
 *   <li>Structured Content (INPUT, FILL_GAPS, SENTENCE_BUILDER) — не поддерживается legacy API;
 *       используйте {@code /api/v1/questions} (assessment).</li>
 * </ul>
 *
 * @param questionType  тип вопроса (SSOT: {@link QuestionType})
 * @param correctAnswer правильный ответ для SHORT_TEXT/NUMBER/EXPRESSION/FILL_IN_BLANKS; null для choice-типов
 * @param options       варианты ответа для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE; null для остальных
 * @param flowType      сценарий прохождения (ONBOARDING, LEARNING) — не влияет на структуру ответа
 */
public record CreateQuestionRequest(
    @NotNull @Positive
    Long subjectId,
    @NotNull @Positive
    Long topicId,
    @NotNull @Positive
    Long chapterId,
    @NotBlank @Size(max = 5000)
    String question,
    @NotNull
    QuestionType questionType,
    @Size(max = 500)
    String correctAnswer,
    @NotNull @Positive
    Integer points,
    boolean active,
    @NotNull
    QuestionFlowType flowType,
    @NotNull
    QuestionDifficulty difficulty,
    @Valid
    List<CreateOptionRequest> options
) {}
