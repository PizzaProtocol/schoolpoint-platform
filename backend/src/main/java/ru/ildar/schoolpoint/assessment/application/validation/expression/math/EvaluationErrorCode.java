package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Коды ошибок при вычислении точного рационального значения выражения.
 *
 * <p>Используются {@link EvaluationException} для классификации причин,
 * по которым вычисление AST не может быть выполнено.
 *
 * <p>Решение PO по F-04 утверждено: вариант S1 (regroup Core).
 * Семантика цепочек умножения и деления определена однозначно.
 */
public enum EvaluationErrorCode {

    /**
     * Деление на ноль при вычислении.
     */
    DIVISION_BY_ZERO,

    /**
     * Использование неподдерживаемой операции или конструкции.
     */
    UNSUPPORTED_OPERATION,

    /**
     * Другая ошибка вычисления, не классифицированная выше.
     */
    EVALUATION_ERROR,

    // === Ошибки расширения math-core-extension-v1 (Stage 5.3) ===

    /**
     * Показатель степени вне допустимого диапазона: |k| > 4096.
     */
    EXPONENT_OUT_OF_RANGE,

    /**
     * Индекс корня вне допустимого диапазона: n < 2 или n > 100.
     */
    ROOT_INDEX_OUT_OF_RANGE,

    /**
     * Индекс корня не является целым числом.
     */
    ROOT_INDEX_NOT_INTEGER,

    /**
     * Чётный корень из отрицательного числа.
     */
    EVEN_ROOT_OF_NEGATIVE,

    /**
     * Точный корень не существует (рациональный результат невозможен).
     */
    EXACT_ROOT_NOT_EXISTS,

    /**
     * Исчерпан общий бюджет AST (MAX_AST_BUDGET).
     */
    BUDGET_EXHAUSTED,

    /**
     * Результат превышает MAX_RESULT_BITS = 4096.
     */
    RESULT_BITS_EXCEEDED,

    /**
     * Временное промежуточное значение превышает MAX_TEMP_BITS = 8193.
     */
    TEMP_BITS_EXCEEDED,

    /**
     * 0^0 — неопределенная форма.
     */
    ZERO_POWER_ZERO,

    /**
     * 0 в отрицательной степени — деление на ноль.
     */
    ZERO_NEGATIVE_POWER
}
