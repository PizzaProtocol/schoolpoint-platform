package ru.ildar.schoolpoint.assessment.application.dto;

import java.util.Map;
import java.util.UUID;

/**
 * Результат проверки ответа на INPUT-вопрос.
 *
 * @param questionVersionId версия вопроса, на которую был дан ответ
 * @param inputResults      результат по каждому полю: {@code {"input_1": true, "input_2": false}}
 * @param correct           true, если все поля верны
 * @param earnedPoints      начисленные баллы: round(points * correctInputs / totalInputs)
 * @param maxPoints         максимальный балл вопроса
 */
public record InputAnswerResult(
        UUID questionVersionId,
        Map<String, Boolean> inputResults,
        boolean correct,
        int earnedPoints,
        int maxPoints
) {
}
