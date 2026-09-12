package ru.ildar.schoolpoint.assessment.domain;

/**
 * Агрегированный статус оценки вопроса после отправки ответа.
 *
 * <ul>
 *   <li>{@code EVALUATED} — все поля имеют режим IMMEDIATE;
 *       {@code correct} и {@code earnedPoints} итоговые.</li>
 *   <li>{@code PENDING} — хотя бы одно поле в режиме DEFERRED;
 *       {@code correct} и {@code earnedPoints} замаскированы (null).</li>
 *   <li>{@code NOT_EVALUATED} — все поля в режиме NO_EVALUATION;
 *       оценка не проводилась.</li>
 * </ul>
 */
public enum QuestionEvaluationStatus {
    EVALUATED,
    PENDING,
    NOT_EVALUATED
}
