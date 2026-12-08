package ru.ildar.schoolpoint.assessment.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

/**
 * Student-safe view of a SHORT_TEXT, NUMBER or EXPRESSION question (without correct answer).
 *
 * @param questionVersionId    версия вопроса, на которую нужно ответить
 * @param questionText         текст вопроса
 * @param questionType         тип вопроса (SHORT_TEXT, NUMBER или EXPRESSION)
 * @param points               максимальный балл за вопрос
 * @param answerFeedbackMode   режим обратной связи
 * @param assignmentCompleted  подтверждённое завершение всей назначенной работы
 * @param explanation          авторское объяснение (null, если уровень 2 не раскрыт)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StudentSimpleValueQuestionResponse(
        UUID questionVersionId,
        String questionText,
        QuestionType questionType,
        int points,
        AnswerFeedbackMode answerFeedbackMode,
        boolean assignmentCompleted,
        String explanation
) {
}