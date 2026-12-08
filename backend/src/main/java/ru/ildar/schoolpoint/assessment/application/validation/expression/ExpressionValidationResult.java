package ru.ildar.schoolpoint.assessment.application.validation.expression;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import ru.ildar.schoolpoint.math.fraction.FractionFormAnalyzer;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationResult;

/**
 * Результат проверки математического ответа типа EXPRESSION.
 *
 * <p>Неизменяемый контракт результата, возвращаемый {@link ExpressionValidator}.
 * Содержит типизированный статус и диагностическую информацию без раскрытия
 * внутренних деталей реализации Math Engine.
 *
 * <p>Статусы:
 * <ul>
 *   <li>{@link ExpressionValidationStatus#VERIFIED} — ответ ученика математически эквивалентен эталонному.
 *       Поля ошибок — {@code null}.</li>
 *   <li>{@link ExpressionValidationStatus#NOT_VERIFIED} — ответ ученика не эквивалентен эталонному.
 *       Поля ошибок — {@code null}.</li>
 *   <li>{@link ExpressionValidationStatus#INVALID_CONTRACT} — ошибка эталона (конфигурации).
 *       {@code contractErrorCode} содержит код ошибки; {@code studentErrorCode} — {@code null}.</li>
 *   <li>{@link ExpressionValidationStatus#INVALID_SYNTAX} — синтаксическая ошибка ответа ученика.
 *       {@code studentErrorCode} содержит код ошибки; {@code contractErrorCode} — {@code null}.</li>
 *   <li>{@link ExpressionValidationStatus#NON_EVALUABLE} — ответ ученика синтаксически корректен,
 *       но не вычислим (деление на ноль, превышение лимитов).
 *       {@code studentErrorCode} содержит код ошибки; {@code contractErrorCode} — {@code null}.</li>
 * </ul>
 *
 * <p>Диагностическая информация ({@code studentErrorCode}, {@code contractErrorCode},
 * {@code diagnosticInfo}) предназначена для логирования и отладки, не для прямого
 * показа пользователю. Внутренние детали Math Engine (AST, промежуточные значения и т.п.)
 * не раскрываются.
 *
 * <p>Side-channel: {@code fractionFormAnalysis} — результат анализа форм дробей,
 * не влияющий на математическую оценку. Заполняется независимо от статуса валидации.
 *
 * <p>Side-channel: {@code recommendations} — педагогические рекомендации (Этап 4),
 * не влияющие на математическую оценку. Заполняются независимо от статуса валидации.
 *
 * @see ExpressionValidator
 * @see ExpressionValidationStatus
 * @see ExpressionStudentErrorCode
 * @see ExpressionContractErrorCode
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ExpressionValidationResult(
        ExpressionValidationStatus status,
        ExpressionStudentErrorCode studentErrorCode,
        ExpressionContractErrorCode contractErrorCode,
        String diagnosticInfo,
        List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
        RecommendationResult recommendations
) {
    /**
     * Создаёт результат с валидацией соответствия статуса и кодов ошибок.
     *
     * @param status статус проверки
     * @param studentErrorCode код ошибки ученика (только для INVALID_SYNTAX, NON_EVALUABLE)
     * @param contractErrorCode код ошибки эталона (только для INVALID_CONTRACT)
     * @param diagnosticInfo дополнительная диагностическая информация (опционально)
     * @param fractionFormAnalysis результаты анализа форм дробей (side-channel, не влияет на оценку)
     * @param recommendations педагогические рекомендации (side-channel, не влияет на оценку)
     * @throws IllegalArgumentException если статус и коды ошибок не соответствуют друг другу
     */
    public ExpressionValidationResult {
        Objects.requireNonNull(status, "status must not be null");

        // Валидация соответствия статуса и кодов ошибок
        switch (status) {
            case VERIFIED, NOT_VERIFIED -> {
                if (studentErrorCode != null) {
                    throw new IllegalArgumentException(
                            "studentErrorCode must be null for status " + status);
                }
                if (contractErrorCode != null) {
                    throw new IllegalArgumentException(
                            "contractErrorCode must be null for status " + status);
                }
            }
            case INVALID_CONTRACT -> {
                if (contractErrorCode == null) {
                    throw new IllegalArgumentException(
                            "contractErrorCode must not be null for status INVALID_CONTRACT");
                }
                if (studentErrorCode != null) {
                    throw new IllegalArgumentException(
                            "studentErrorCode must be null for status INVALID_CONTRACT");
                }
            }
            case INVALID_SYNTAX, NON_EVALUABLE -> {
                if (studentErrorCode == null) {
                    throw new IllegalArgumentException(
                            "studentErrorCode must not be null for status " + status);
                }
                if (contractErrorCode != null) {
                    throw new IllegalArgumentException(
                            "contractErrorCode must be null for status " + status);
                }
            }
        }
    }

    /**
     * Создаёт успешный результат проверки (VERIFIED).
     */
    public static ExpressionValidationResult verified() {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.VERIFIED, null, null, null, List.of(), RecommendationResult.empty());
    }

    /**
     * Создаёт результат несоответствия (NOT_VERIFIED).
     */
    public static ExpressionValidationResult notVerified() {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NOT_VERIFIED, null, null, null, List.of(), RecommendationResult.empty());
    }

    /**
     * Создаёт результат ошибки эталона (INVALID_CONTRACT).
     */
    public static ExpressionValidationResult invalidContract(
            ExpressionContractErrorCode contractErrorCode, String diagnosticInfo) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_CONTRACT, null, contractErrorCode, diagnosticInfo, List.of(), RecommendationResult.empty());
    }

    /**
     * Создаёт результат синтаксической ошибки ученика (INVALID_SYNTAX).
     */
    public static ExpressionValidationResult invalidSyntax(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_SYNTAX, studentErrorCode, null, diagnosticInfo, List.of(), RecommendationResult.empty());
    }

    /**
     * Создаёт результат невычислимого ответа ученика (NON_EVALUABLE).
     */
    public static ExpressionValidationResult nonEvaluatable(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NON_EVALUABLE, studentErrorCode, null, diagnosticInfo, List.of(), RecommendationResult.empty());
    }

    /**
     * Создаёт успешный результат проверки (VERIFIED) с анализом форм дробей.
     */
    public static ExpressionValidationResult verified(
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.VERIFIED, null, null, null, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                RecommendationResult.empty());
    }

    /**
     * Создаёт результат несоответствия (NOT_VERIFIED) с анализом форм дробей.
     */
    public static ExpressionValidationResult notVerified(
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NOT_VERIFIED, null, null, null, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                RecommendationResult.empty());
    }

    /**
     * Создаёт результат ошибки эталона (INVALID_CONTRACT) с анализом форм дробей.
     */
    public static ExpressionValidationResult invalidContract(
            ExpressionContractErrorCode contractErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_CONTRACT, null, contractErrorCode, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                RecommendationResult.empty());
    }

    /**
     * Создаёт результат синтаксической ошибки ученика (INVALID_SYNTAX) с анализом форм дробей.
     */
    public static ExpressionValidationResult invalidSyntax(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_SYNTAX, studentErrorCode, null, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                RecommendationResult.empty());
    }

    /**
     * Создаёт результат невычислимого ответа ученика (NON_EVALUABLE) с анализом форм дробей.
     */
    public static ExpressionValidationResult nonEvaluatable(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NON_EVALUABLE, studentErrorCode, null, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                RecommendationResult.empty());
    }

    /**
     * Создаёт успешный результат проверки (VERIFIED) с анализом форм дробей и рекомендациями.
     */
    public static ExpressionValidationResult verified(
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.VERIFIED, null, null, null, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                recommendations != null ? recommendations : RecommendationResult.empty());
    }

    /**
     * Создаёт результат несоответствия (NOT_VERIFIED) с анализом форм дробей и рекомендациями.
     */
    public static ExpressionValidationResult notVerified(
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NOT_VERIFIED, null, null, null, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                recommendations != null ? recommendations : RecommendationResult.empty());
    }

    /**
     * Создаёт результат ошибки эталона (INVALID_CONTRACT) с анализом форм дробей и рекомендациями.
     */
    public static ExpressionValidationResult invalidContract(
            ExpressionContractErrorCode contractErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_CONTRACT, null, contractErrorCode, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                recommendations != null ? recommendations : RecommendationResult.empty());
    }

    /**
     * Создаёт результат синтаксической ошибки ученика (INVALID_SYNTAX) с анализом форм дробей и рекомендациями.
     */
    public static ExpressionValidationResult invalidSyntax(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.INVALID_SYNTAX, studentErrorCode, null, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                recommendations != null ? recommendations : RecommendationResult.empty());
    }

    /**
     * Создаёт результат невычислимого ответа ученика (NON_EVALUABLE) с анализом форм дробей и рекомендациями.
     */
    public static ExpressionValidationResult nonEvaluatable(
            ExpressionStudentErrorCode studentErrorCode, String diagnosticInfo,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        return new ExpressionValidationResult(
                ExpressionValidationStatus.NON_EVALUABLE, studentErrorCode, null, diagnosticInfo, 
                fractionFormAnalysis != null ? fractionFormAnalysis : List.of(),
                recommendations != null ? recommendations : RecommendationResult.empty());
    }

    /**
     * Проверяет, прошла ли проверка успешно (VERIFIED).
     */
    public boolean isVerified() {
        return status == ExpressionValidationStatus.VERIFIED;
    }

    /**
     * Проверяет, содержит ли результат ошибку эталона.
     */
    public boolean isContractError() {
        return status == ExpressionValidationStatus.INVALID_CONTRACT;
    }

    /**
     * Проверяет, содержит ли результат ошибку ответа ученика.
     */
    public boolean isStudentError() {
        return status == ExpressionValidationStatus.INVALID_SYNTAX
                || status == ExpressionValidationStatus.NON_EVALUABLE;
    }

    /**
     * Возвращает код ошибки ученика, если применимо.
     */
    public Optional<ExpressionStudentErrorCode> getStudentErrorCode() {
        return Optional.ofNullable(studentErrorCode);
    }

    /**
     * Возвращает код ошибки эталона, если применимо.
     */
    public Optional<ExpressionContractErrorCode> getContractErrorCode() {
        return Optional.ofNullable(contractErrorCode);
    }

    /**
     * Возвращает диагностическую информацию, если есть.
     */
    public Optional<String> getDiagnosticInfo() {
        return Optional.ofNullable(diagnosticInfo);
    }

    /**
     * Возвращает результаты анализа форм дробей (side-channel).
     * Не влияет на математическую оценку.
     */
    public List<FractionFormAnalyzer.FractionAnalysisResult> getFractionFormAnalysis() {
        return fractionFormAnalysis != null ? fractionFormAnalysis : List.of();
    }

    /**
     * Возвращает педагогические рекомендации (side-channel, Этап 4).
     * Не влияет на математическую оценку.
     */
    public RecommendationResult getRecommendations() {
        return recommendations != null ? recommendations : RecommendationResult.empty();
    }
}
