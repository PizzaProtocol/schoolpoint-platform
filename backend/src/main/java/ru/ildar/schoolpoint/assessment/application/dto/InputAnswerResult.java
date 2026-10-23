package ru.ildar.schoolpoint.assessment.application.dto;

import java.util.Map;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;

/**
 * Результат проверки ответа на INPUT-вопрос.
 *
 * @param questionVersionId   версия вопроса, на которую был дан ответ
 * @param evaluationStatus    агрегированный статус: EVALUATED / PENDING / NOT_EVALUATED
 * @param inputStatuses       статус по каждому полю: {@code CORRECT / INCORRECT / HIDDEN / NOT_EVALUATED}
 * @param correct             true, если все IMMEDIATE-поля верны; null если PENDING или NOT_EVALUATED
 * @param earnedPoints        начисленные баллы; null если PENDING или NOT_EVALUATED
 * @param maxPoints           максимальный балл вопроса
 * @param assignmentCompleted подтверждённое завершение всей назначенной работы (источник истины — сервер)
 * @param explanation         авторское объяснение; null, если уровень 2 обратной связи не раскрыт
 */
public record InputAnswerResult(
        UUID questionVersionId,
        QuestionEvaluationStatus evaluationStatus,
        Map<String, InputEvaluationStatus> inputStatuses,
        Boolean correct,
        Integer earnedPoints,
        int maxPoints,
        boolean assignmentCompleted,
        String explanation
) {
}
