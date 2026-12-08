package ru.ildar.schoolpoint.assessment.application.verification.model;

/**
 * Коды ошибок эталонных данных проверки математического решения.
 *
 * <p>Используются для эталонного ответа и семантического выражения задачи.
 * Не являются кодами ошибок ученика и не подменяют
 * {@code ExpressionStudentErrorCode}.
 */
public enum VerificationInputErrorCode {
    /** Эталонный ответ задания не может быть разобран или вычислен. */
    REFERENCE_NOT_EVALUABLE,

    /** Семантическое выражение задачи (SPE) не может быть разобрано. */
    PROBLEM_PARSE_ERROR
}
