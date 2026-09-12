package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;

/**
 * Teacher-представление попытки ответа ученика на INPUT/FILL_GAPS вопрос.
 *
 * @param attemptId      идентификатор попытки
 * @param questionVersionId версия вопроса
 * @param studentId      идентификатор ученика
 * @param studentName    имя ученика (разрешается на этапе запроса)
 * @param answers        ответы ученика: inputId → значение
 * @param inputStatuses  статус по каждому полю: CORRECT / INCORRECT / HIDDEN / NOT_EVALUATED
 * @param correct        общий результат: true = все верно, false = есть ошибки, null = не оценивался
 * @param earnedPoints   начисленные баллы, null = не оценивался
 * @param maxPoints      максимальный балл вопроса
 * @param createdAt      время создания попытки
 */
public record QuestionAttemptResponse(
        UUID attemptId,
        UUID questionVersionId,
        Long studentId,
        String studentName,
        Map<String, String> answers,
        Map<String, InputEvaluationStatus> inputStatuses,
        Boolean correct,
        Integer earnedPoints,
        int maxPoints,
        Instant createdAt
) {
}
