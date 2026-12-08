package ru.ildar.schoolpoint.assessment.application.verification.model;

/**
 * Назначение выражения, которое передаётся в нормализацию Stage 6.6.
 *
 * <p>Роль определяет классификацию ошибок: ошибки ответа ученика не должны
 * смешиваться с ошибками эталонных данных задания.
 */
public enum VerificationInputRole {
    /** Шаг ответа ученика: задаётся расширенная грамматика L_ext. */
    STUDENT_ANSWER,

    /** Канонический эталонный ответ задания: обрабатывается по L_v1. */
    CORRECT_ANSWER,

    /** Семантическое выражение задачи (SPE): обрабатывается по L_v1. */
    PROBLEM_EXPRESSION;

    public boolean isStudentAnswer() {
        return this == STUDENT_ANSWER;
    }

    public boolean isReference() {
        return this == CORRECT_ANSWER || this == PROBLEM_EXPRESSION;
    }

    /**
     * Проверяет, что режим разбора соответствует назначению выражения.
     *
     * @param mode режим {@link ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer}
     * @throws IllegalArgumentException если режим несовместим с ролью
     */
    public void requireCompatibleMode(
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer.Mode mode) {
        if (mode == null) {
            throw new IllegalArgumentException("mode must not be null");
        }
        boolean compatible = switch (this) {
            case STUDENT_ANSWER -> mode == ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer.Mode.L_EXT;
            case CORRECT_ANSWER, PROBLEM_EXPRESSION -> mode == ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer.Mode.L_V1;
        };
        if (!compatible) {
            throw new IllegalArgumentException("Incompatible mode " + mode + " for input role " + this);
        }
    }
}
