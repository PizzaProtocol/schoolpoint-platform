package ru.ildar.schoolpoint.assessment.application.validation.expression;

/**
 * Коды ошибок, возникающих при проверке ответа ученика.
 *
 * <p>Используются только для статусов {@link ExpressionValidationStatus#INVALID_SYNTAX}
 * и {@link ExpressionValidationStatus#NON_EVALUABLE}. Никогда не используются для
 * ошибок эталона ({@link ExpressionValidationStatus#INVALID_CONTRACT}).
 *
 * <p>Соответствуют кодам ошибок Core Math Engine парсера и оценщика
 * ({@code frontend/src/features/lesson-editor/model/math-engine/parser.ts},
 * {@code evaluator.ts}).
 *
 * @see ExpressionValidationResult
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 * @see <a href="file:../../../../../../../../../../docs/specifications/math-core-extension-v1.md">MATH CORE EXTENSION v1 Specification</a>
 */
public enum ExpressionStudentErrorCode {
    /**
     * Пустой ответ или только пробелы.
     */
    EMPTY_ANSWER,

    /**
     * Неподдерживаемая операция (например, степень {@code ^}, переменные).
     */
    UNSUPPORTED_OPERATION,

    /**
     * Некорректная дробь (например, {@code 1//2}).
     */
    INVALID_FRACTION,

    /**
     * Неожиданный токен в выражении.
     */
    UNEXPECTED_TOKEN,

    /**
     * Отсутствует закрывающая скобка.
     */
    MISSING_PARENTHESIS,

    /**
     * Отсутствует операнд (например, {@code 2 +}).
     */
    MISSING_OPERAND,

    /**
     * Деление на ноль при вычислении.
     */
    DIVISION_BY_ZERO,

    /**
     * Превышение максимальной длины выражения (1000 символов после {@code trim}).
     */
    EXPRESSION_TOO_LONG,

    /**
     * Превышение максимальной глубины AST (64).
     */
    AST_DEPTH_EXCEEDED,

    /**
     * Превышение вычислительной нагрузки (слишком много шагов).
     */
    COMPUTATION_LIMIT_EXCEEDED,

    /**
     * Другая ошибка вычисления, не классифицированная выше.
     */
    EVALUATION_ERROR,

    // === Новые коды для math-core-extension-v1 (Stage 5.3) ===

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
     * Ответ не может быть вычислен (например, 0^0, 0^(-k)).
     */
    NON_EVALUABLE
}
