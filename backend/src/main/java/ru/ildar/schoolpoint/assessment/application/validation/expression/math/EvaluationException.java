package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Исключение при вычислении точного рационального значения выражения.
 *
 * <p>Выбрасывается {@link Evaluator}, когда AST не может быть вычислен
 * до точного значения {@link Rational}. Содержит код ошибки для классификации
 * причины невычислимости.
 */
public class EvaluationException extends Exception {

    private final EvaluationErrorCode errorCode;

    /**
     * Создаёт исключение с кодом ошибки и сообщением.
     *
     * @param errorCode код ошибки вычисления
     * @param message   сообщение об ошибке
     */
    public EvaluationException(EvaluationErrorCode errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    /**
     * Создаёт исключение с кодом ошибки, сообщением и причиной.
     *
     * @param errorCode код ошибки вычисления
     * @param message   сообщение об ошибке
     * @param cause     причина исключения
     */
    public EvaluationException(EvaluationErrorCode errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }

    /**
     * Возвращает код ошибки вычисления.
     */
    public EvaluationErrorCode getErrorCode() {
        return errorCode;
    }
}
