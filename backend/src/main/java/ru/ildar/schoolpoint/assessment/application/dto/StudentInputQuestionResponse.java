package ru.ildar.schoolpoint.assessment.application.dto;

import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;

/**
 * Student-представление INPUT-вопроса.
 *
 * <p>Содержит элементы отображения и санитизированные определения полей
 * ({@code id} + {@code inputType}) — правильные ответы никогда не попадают
 * в это представление.
 *
 * @param questionVersionId   идентификатор версии вопроса, на которую студент должен отвечать
 * @param questionText        текст вопроса
 * @param content             элементы отображения (TEXT / INPUT)
 * @param inputs              санитизированные поля ввода без правильных ответов
 * @param points              максимальный балл
 * @param answerFeedbackMode  режим обратной связи (CREATOR_ONLY / IMMEDIATE / AFTER_COMPLETION)
 * @param assignmentCompleted подтверждённое завершение всей назначенной работы (вычисляется сервером)
 * @param explanation         авторское объяснение; null, пока уровень 2 обратной связи не раскрыт
 */
public record StudentInputQuestionResponse(
        UUID questionVersionId,
        String questionText,
        List<InputContentElement> content,
        List<StudentInputDefinition> inputs,
        int points,
        AnswerFeedbackMode answerFeedbackMode,
        boolean assignmentCompleted,
        String explanation
) {
}
