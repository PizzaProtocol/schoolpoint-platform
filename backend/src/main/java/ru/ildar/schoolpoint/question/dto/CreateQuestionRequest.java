package ru.ildar.schoolpoint.question.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.question.entity.QuestionDifficulty;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;
import ru.ildar.schoolpoint.question.enums.QuestionType;

import java.util.List;

/**
 * @param questionType  тип вопроса (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER)
 * @param correctAnswer правильный ответ для SHORT_TEXT и NUMBER; должен быть null для choice-типов
 * @param options       варианты ответа для SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE; должен быть null для SHORT_TEXT и NUMBER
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
