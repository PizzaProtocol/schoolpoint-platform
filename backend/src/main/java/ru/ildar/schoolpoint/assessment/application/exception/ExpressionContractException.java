package ru.ildar.schoolpoint.assessment.application.exception;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode;
import ru.ildar.schoolpoint.common.exception.BaseException;

import java.util.Set;

/**
 * Исключение нарушения входного контракта EXPRESSION v1 (ошибки эталонного ответа).
 *
 * <p>Используется для кодов:
 * <ul>
 *   <li>{@link ExpressionContractErrorCode#MISSING_CORRECT_ANSWER}</li>
 *   <li>{@link ExpressionContractErrorCode#INVALID_CANONICAL_FORMAT}</li>
 *   <li>{@link ExpressionContractErrorCode#CORRECT_ANSWER_TOO_LONG}</li>
 * </ul>
 *
 * <p>Все эти ошибки приводят к HTTP 500 (внутренняя ошибка сервера, так как
 * эталонный ответ является частью конфигурации задания, а не вводом ученика).
 *
 * <p>Диагностическая информация хранится внутри исключения и доступна для
 * серверного логирования, но не раскрывается в публичном HTTP-ответе.
 */
public class ExpressionContractException extends BaseException {

    private static final Set<ExpressionContractErrorCode> ALLOWED_CODES = Set.of(
            ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
            ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT,
            ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG
    );

    private final ExpressionContractErrorCode errorCode;
    private final String diagnosticInfo;

    /**
     * @param errorCode       код ошибки контракта
     * @param message         безопасное сообщение для клиента
     * @param diagnosticInfo  внутренняя диагностика (не возвращается клиенту)
     * @throws IllegalArgumentException если код null или не входит в допустимый набор
     */
    public ExpressionContractException(ExpressionContractErrorCode errorCode,
                                       String message,
                                       String diagnosticInfo) {
        this(errorCode, message, diagnosticInfo, null);
    }

    /**
     * @param errorCode       код ошибки контракта
     * @param message         безопасное сообщение для клиента
     * @param diagnosticInfo  внутренняя диагностика (не возвращается клиенту)
     * @param cause           причина исключения
     * @throws IllegalArgumentException если код null или не входит в допустимый набор
     */
    public ExpressionContractException(ExpressionContractErrorCode errorCode,
                                       String message,
                                       String diagnosticInfo,
                                       Throwable cause) {
        super(message, validateCode(errorCode).name(), cause);
        this.errorCode = validateCode(errorCode);
        this.diagnosticInfo = diagnosticInfo;
    }

    /**
     * Проверяет код ошибки на null и принадлежность допустимому множеству.
     *
     * @param errorCode код для валидации
     * @return проверенный код
     * @throws IllegalArgumentException если код null или недопустим
     */
    private static ExpressionContractErrorCode validateCode(ExpressionContractErrorCode errorCode) {
        if (errorCode == null || !ALLOWED_CODES.contains(errorCode)) {
            throw new IllegalArgumentException(
                    "Недопустимый код ошибки для ExpressionContractException: " + errorCode
                            + ". Допустимые: " + ALLOWED_CODES);
        }
        return errorCode;
    }

    public ExpressionContractErrorCode getErrorCode() {
        return errorCode;
    }

    /**
     * Возвращает внутреннюю диагностическую информацию.
     *
     * <p>Предназначена только для серверного логирования. Не должна попадать
     * в {@link ru.ildar.schoolpoint.common.exception.ErrorResponse}.
     */
    public String getDiagnosticInfo() {
        return diagnosticInfo;
    }
}
