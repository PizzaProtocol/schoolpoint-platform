package ru.ildar.schoolpoint.assessment.application.exception;

import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * Исключение при технической невозможности проверить ответ EXPRESSION.
 *
 * <p>Срабатывает при исчерпании вычислительного бюджета (COMPUTATION_BUDGET_EXHAUSTED)
 * при оценке эталона или ответа ученика. В соответствии с правилом OQ-17:
 * <ul>
 *   <li>Не является ошибкой ученика</li>
 *   <li>Не влияет на оценку, баллы, XP и прогресс</li>
 *   <li>Не отображается как «Неправильно»</li>
 *   <li>Показывает сообщение о временной недоступности проверки</li>
 *   <li>Допускает повторную проверку</li>
 * </ul>
 */
public class ExpressionTechnicalFailureException extends BusinessException {

    private final String diagnosticInfo;

    public ExpressionTechnicalFailureException(String message, String diagnosticInfo) {
        super(message, "EXPRESSION_CHECK_TEMPORARILY_UNAVAILABLE");
        this.diagnosticInfo = diagnosticInfo;
    }

    public String getDiagnosticInfo() {
        return diagnosticInfo;
    }
}
