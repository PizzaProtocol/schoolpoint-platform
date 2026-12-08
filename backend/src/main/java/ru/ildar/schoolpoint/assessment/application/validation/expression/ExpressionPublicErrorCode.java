package ru.ildar.schoolpoint.assessment.application.validation.expression;

/**
 * Публичный каталог кодов ошибок ответа ученика для EXPRESSION v1.
 *
 * <p>Состав зафиксирован решением PO (интеграционный контракт §5.2, §10.1):
 * четыре кода, которые могут быть переданы клиенту в поле
 * {@code InputAnswerResult.publicErrorCode}. Внутренние коды
 * {@link ExpressionStudentErrorCode} не являются публичным контрактом.
 *
 * @see ExpressionStudentErrorCode
 */
public enum ExpressionPublicErrorCode {
    EMPTY_ANSWER,
    INVALID_FORMAT,
    EXPRESSION_TOO_LONG,
    NON_EVALUABLE;

    /**
     * Возвращает публичный код по утверждённой таблице соответствий §5.2.
     *
     * <p>{@code null} для внутренних причин, которым публичного соответствия
     * не установлено; такие причины не раскрываются клиенту.
     */
    public static ExpressionPublicErrorCode fromStudentErrorCode(ExpressionStudentErrorCode studentErrorCode) {
        if (studentErrorCode == null) {
            return null;
        }
        return switch (studentErrorCode) {
            case EMPTY_ANSWER -> EMPTY_ANSWER;
            case INVALID_FRACTION, UNEXPECTED_TOKEN, MISSING_PARENTHESIS, AST_DEPTH_EXCEEDED -> INVALID_FORMAT;
            case EXPRESSION_TOO_LONG -> EXPRESSION_TOO_LONG;
            case UNSUPPORTED_OPERATION, DIVISION_BY_ZERO -> NON_EVALUABLE;
            case MISSING_OPERAND, EVALUATION_ERROR, COMPUTATION_LIMIT_EXCEEDED -> null;
            case EXPONENT_OUT_OF_RANGE, ROOT_INDEX_OUT_OF_RANGE, ROOT_INDEX_NOT_INTEGER,
                 EVEN_ROOT_OF_NEGATIVE, EXACT_ROOT_NOT_EXISTS, NON_EVALUABLE -> NON_EVALUABLE;
        };
    }
}
