package ru.ildar.schoolpoint.assessment.application.validation.expression;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Запрос на проверку математического ответа типа EXPRESSION.
 *
 * <p>Неизменяемый контракт входных данных для {@link ExpressionValidator}.
 * Содержит эталонный ответ и ответ ученика.
 * Валидация формата эталона (наличие, длина, каноничность) выполняется
 * внутри валидатора и классифицируется как {@link ExpressionValidationStatus#INVALID_CONTRACT}.
 *
 * <p>Поля:
 * <ul>
 *   <li>{@code correctAnswer} — эталонный ответ в виде строки. Может быть {@code null},
 *       пустым или состоящим из пробелов. Допустимые формы эталона описаны в
 *       спецификации EXPRESSION v1 (канонические формы §4.1 и legacy-числовые формы §4.3:
 *       {@code 15/10}, {@code 20/2}, {@code 1.5}, {@code -0.5}, {@code 5/1}, {@code 0/5}).
 *       Лимит 500 символов применяется после {@code trim}.</li>
 *   <li>{@code studentAnswer} — ответ ученика.
 *       <ul>
 *         <li>{@code null} классифицируется как {@link ExpressionValidationStatus#INVALID_CONTRACT}
 *             (отсутствие поля в запросе).</li>
 *         <li>Пустая строка или строка, состоящая только из пробелов, классифицируется как
 *             {@link ExpressionValidationStatus#INVALID_SYNTAX} с кодом
 *             {@link ExpressionStudentErrorCode#EMPTY_ANSWER}.</li>
 *         <li>Непустая строка передаётся на разбор по грамматике L_v1 (§4.2).</li>
 *       </ul>
 * </ul>
 *
 * <p>Контракт не содержит математической логики и не зависит от конкретной
 * реализации парсера или оценщика.
 *
 * @see ExpressionValidationResult
 * @see ExpressionValidator
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ExpressionValidationRequest(
        String correctAnswer,
        String studentAnswer
) {
    /**
     * Проверяет, что эталонный ответ отсутствует, {@code null} или состоит только из пробелов.
     */
    public boolean isCorrectAnswerMissing() {
        return correctAnswer == null || correctAnswer.isBlank();
    }

    /**
     * Проверяет, что ответ ученика — {@code null} (поле отсутствует в запросе).
     * Такой запрос классифицируется как {@link ExpressionValidationStatus#INVALID_CONTRACT}.
     */
    public boolean isStudentAnswerMissing() {
        return studentAnswer == null;
    }

    /**
     * Проверяет, что ответ ученика — пустая строка или строка, состоящая только из пробелов.
     * Такой ответ классифицируется как {@link ExpressionValidationStatus#INVALID_SYNTAX}
     * с кодом {@link ExpressionStudentErrorCode#EMPTY_ANSWER}.
     */
    public boolean isStudentAnswerEmpty() {
        return studentAnswer != null && studentAnswer.isBlank();
    }
}
