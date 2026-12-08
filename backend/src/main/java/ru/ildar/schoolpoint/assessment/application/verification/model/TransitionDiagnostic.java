package ru.ildar.schoolpoint.assessment.application.verification.model;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus;

import java.util.Objects;
import java.util.Optional;

/**
 * Структурированная диагностическая информация о результате проверки перехода.
 *
 * <p>Заменяет неструктурированную строку {@code diagnosticInfo} в {@link StepTransition}
 * на типизированное представление с кодом, сообщением, источником и контекстом.
 *
 * <p>Неизменяемый value-object. Потокобезопасен.
 */
public final class TransitionDiagnostic {

    private final TransitionDiagnosticCode code;
    private final String message;
    private final DiagnosticSource source;
    private final Optional<TransitionRule> relatedRule;
    private final Optional<EvaluationErrorCode> evaluationErrorCode;
    private final Optional<ExpressionStudentErrorCode> studentErrorCode;
    private final Optional<VerificationInputErrorCode> referenceErrorCode;
    private final String fromStepExpression;
    private final String toStepExpression;

    // Для обоих шагов — храним коды обоих
    private final Optional<EvaluationErrorCode> fromEvaluationErrorCode;
    private final Optional<EvaluationErrorCode> toEvaluationErrorCode;
    private final Optional<ExpressionStudentErrorCode> fromStudentErrorCode;
    private final Optional<ExpressionStudentErrorCode> toStudentErrorCode;
    private final Optional<VerificationInputErrorCode> fromReferenceErrorCode;
    private final Optional<VerificationInputErrorCode> toReferenceErrorCode;

    private TransitionDiagnostic(
            TransitionDiagnosticCode code,
            String message,
            DiagnosticSource source,
            Optional<TransitionRule> relatedRule,
            Optional<EvaluationErrorCode> evaluationErrorCode,
            Optional<ExpressionStudentErrorCode> studentErrorCode,
            Optional<VerificationInputErrorCode> referenceErrorCode,
            // Both-steps fields
            Optional<EvaluationErrorCode> fromEvaluationErrorCode,
            Optional<EvaluationErrorCode> toEvaluationErrorCode,
            Optional<ExpressionStudentErrorCode> fromStudentErrorCode,
            Optional<ExpressionStudentErrorCode> toStudentErrorCode,
            Optional<VerificationInputErrorCode> fromReferenceErrorCode,
            Optional<VerificationInputErrorCode> toReferenceErrorCode,
            String fromStepExpression,
            String toStepExpression) {
        this.code = Objects.requireNonNull(code, "code");
        this.message = Objects.requireNonNull(message, "message");
        this.source = Objects.requireNonNull(source, "source");
        this.relatedRule = Objects.requireNonNull(relatedRule, "relatedRule");
        this.evaluationErrorCode = Objects.requireNonNull(evaluationErrorCode, "evaluationErrorCode");
        this.studentErrorCode = Objects.requireNonNull(studentErrorCode, "studentErrorCode");
        this.referenceErrorCode = Objects.requireNonNull(referenceErrorCode, "referenceErrorCode");
        this.fromEvaluationErrorCode = Objects.requireNonNull(fromEvaluationErrorCode, "fromEvaluationErrorCode");
        this.toEvaluationErrorCode = Objects.requireNonNull(toEvaluationErrorCode, "toEvaluationErrorCode");
        this.fromStudentErrorCode = Objects.requireNonNull(fromStudentErrorCode, "fromStudentErrorCode");
        this.toStudentErrorCode = Objects.requireNonNull(toStudentErrorCode, "toStudentErrorCode");
        this.fromReferenceErrorCode = Objects.requireNonNull(fromReferenceErrorCode, "fromReferenceErrorCode");
        this.toReferenceErrorCode = Objects.requireNonNull(toReferenceErrorCode, "toReferenceErrorCode");
        this.fromStepExpression = Objects.requireNonNull(fromStepExpression, "fromStepExpression");
        this.toStepExpression = Objects.requireNonNull(toStepExpression, "toStepExpression");
    }

    // ==================== FACTORY METHODS FOR SINGLE STEP ====================

    /**
     * Создаёт диагностику для TECHNICAL_FAILURE из состояния шага
     * с небюджетной причиной. Для бюджетных причин используйте
     * {@link #stepBudgetExhausted(ParsedStep, ParsedStep, EvaluationErrorCode, String)}.
     */
    public static TransitionDiagnostic stepTechnicalFailure(
            ParsedStep fromStep, ParsedStep toStep, EvaluationErrorCode errorCode, String detail) {
        boolean fromFailed = fromStep.isTechnicalFailure();
        boolean toFailed = toStep.isTechnicalFailure();
        DiagnosticSource source = fromFailed && toFailed ? DiagnosticSource.BOTH_STEPS
                : fromFailed ? DiagnosticSource.FROM_STEP
                : DiagnosticSource.TO_STEP;

        String msg = "TECHNICAL_FAILURE в " + source.getDescription().toLowerCase()
                + ": " + errorCode + (detail.isEmpty() ? "" : " — " + detail);

        EvaluationErrorCode fromCode = fromFailed ? errorCode : null;
        EvaluationErrorCode toCode = toFailed ? errorCode : null;

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE,
                msg,
                source,
                Optional.empty(),
                Optional.ofNullable(errorCode),
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromCode),
                Optional.ofNullable(toCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для TECHNICAL_FAILURE в обоих шагах с разными кодами ошибок
     * (небюджетные или смешанные причины). Для чисто бюджетных причин используйте
     * {@link #stepBudgetExhaustedBothSteps(ParsedStep, ParsedStep, EvaluationErrorCode, EvaluationErrorCode, String)}.
     */
    public static TransitionDiagnostic stepTechnicalFailureBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            EvaluationErrorCode fromErrorCode, EvaluationErrorCode toErrorCode, String detail) {
        String msg = "TECHNICAL_FAILURE в обоих шагах: from=" + fromErrorCode + ", to=" + toErrorCode
                + (detail.isEmpty() ? "" : " — " + detail);

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE,
                msg,
                DiagnosticSource.BOTH_STEPS,
                Optional.empty(),
                Optional.empty(), // используем from/to поля
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromErrorCode),
                Optional.ofNullable(toErrorCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для TECHNICAL_FAILURE из-за исчерпания бюджета/лимитов бит
     * в одном шаге (состояние {@link ParsedStep.State#TECHNICAL_FAILURE}).
     */
    public static TransitionDiagnostic stepBudgetExhausted(
            ParsedStep fromStep, ParsedStep toStep, EvaluationErrorCode errorCode, String detail) {
        boolean fromFailed = fromStep.isTechnicalFailure();
        boolean toFailed = toStep.isTechnicalFailure();
        DiagnosticSource source = fromFailed && toFailed ? DiagnosticSource.BOTH_STEPS
                : fromFailed ? DiagnosticSource.FROM_STEP
                : DiagnosticSource.TO_STEP;

        String msg = "BUDGET_EXHAUSTED в " + source.getDescription().toLowerCase()
                + ": " + errorCode + (detail.isEmpty() ? "" : " — " + detail);

        EvaluationErrorCode fromCode = fromFailed ? errorCode : null;
        EvaluationErrorCode toCode = toFailed ? errorCode : null;

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED,
                msg,
                source,
                Optional.empty(),
                Optional.ofNullable(errorCode),
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromCode),
                Optional.ofNullable(toCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для TECHNICAL_FAILURE из-за исчерпания бюджета/лимитов бит
     * в обоих шагах с разными кодами ошибок.
     */
    public static TransitionDiagnostic stepBudgetExhaustedBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            EvaluationErrorCode fromErrorCode, EvaluationErrorCode toErrorCode, String detail) {
        String msg = "BUDGET_EXHAUSTED в обоих шагах: from=" + fromErrorCode + ", to=" + toErrorCode
                + (detail.isEmpty() ? "" : " — " + detail);

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED,
                msg,
                DiagnosticSource.BOTH_STEPS,
                Optional.empty(),
                Optional.empty(), // используем from/to поля
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromErrorCode),
                Optional.ofNullable(toErrorCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для TECHNICAL_FAILURE (BUDGET_EXHAUSTED).
     */
    public static TransitionDiagnostic budgetExhausted(
            ParsedStep fromStep, ParsedStep toStep, String detail) {
        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED,
                "BUDGET_EXHAUSTED"
                        + (detail == null || detail.isEmpty() ? "" : ": " + detail),
                DiagnosticSource.EQUIVALENCE_ENGINE,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    public static TransitionDiagnostic equivalenceTechnicalFailure(
            ParsedStep fromStep, ParsedStep toStep, String detail) {
        return new TransitionDiagnostic(
                TransitionDiagnosticCode.TF_EQUIVALENCE_TECHNICAL_FAILURE,
                "TECHNICAL_FAILURE в EquivalenceEngine"
                        + (detail == null || detail.isEmpty() ? "" : ": " + detail),
                DiagnosticSource.EQUIVALENCE_ENGINE,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для NOT_EVALUABLE из состояния PARSE_FAILED шага.
     */
    public static TransitionDiagnostic stepParseFailed(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode studentErrorCode,
            VerificationInputErrorCode referenceErrorCode,
            String detail) {
        boolean fromFailed = fromStep.getState() == ParsedStep.State.PARSE_FAILED;
        boolean toFailed = toStep.getState() == ParsedStep.State.PARSE_FAILED;
        DiagnosticSource source = fromFailed && toFailed ? DiagnosticSource.BOTH_STEPS
                : fromFailed ? DiagnosticSource.FROM_STEP
                : DiagnosticSource.TO_STEP;

        String errorDetail = studentErrorCode != null ? studentErrorCode.name()
                : referenceErrorCode != null ? referenceErrorCode.name()
                : "UNKNOWN";

        String msg = "PARSE_FAILED в " + source.getDescription().toLowerCase()
                + ": " + errorDetail + (detail.isEmpty() ? "" : " — " + detail);

        ExpressionStudentErrorCode fromStudent = fromFailed ? studentErrorCode : null;
        ExpressionStudentErrorCode toStudent = toFailed ? studentErrorCode : null;
        VerificationInputErrorCode fromRef = fromFailed ? referenceErrorCode : null;
        VerificationInputErrorCode toRef = toFailed ? referenceErrorCode : null;

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_STEP_PARSE_FAILED,
                msg,
                source,
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(studentErrorCode),
                Optional.ofNullable(referenceErrorCode),
                Optional.empty(), Optional.empty(),
                Optional.ofNullable(fromStudent), Optional.ofNullable(toStudent),
                Optional.ofNullable(fromRef), Optional.ofNullable(toRef),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для NOT_EVALUABLE из состояния PARSE_FAILED в обоих шагах.
     */
    public static TransitionDiagnostic stepParseFailedBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode fromStudentErrorCode,
            ExpressionStudentErrorCode toStudentErrorCode,
            VerificationInputErrorCode fromReferenceErrorCode,
            VerificationInputErrorCode toReferenceErrorCode,
            String detail) {
        String fromDetail = fromStudentErrorCode != null ? fromStudentErrorCode.name()
                : fromReferenceErrorCode != null ? fromReferenceErrorCode.name() : "UNKNOWN";
        String toDetail = toStudentErrorCode != null ? toStudentErrorCode.name()
                : toReferenceErrorCode != null ? toReferenceErrorCode.name() : "UNKNOWN";

        String msg = "PARSE_FAILED в обоих шагах: from=" + fromDetail + ", to=" + toDetail
                + (detail.isEmpty() ? "" : " — " + detail);

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_STEP_PARSE_FAILED,
                msg,
                DiagnosticSource.BOTH_STEPS,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), // используем from/to поля
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.ofNullable(fromStudentErrorCode), Optional.ofNullable(toStudentErrorCode),
                Optional.ofNullable(fromReferenceErrorCode), Optional.ofNullable(toReferenceErrorCode),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для NOT_EVALUABLE из состояния PARSED_NOT_EVALUABLE шага.
     */
    public static TransitionDiagnostic stepParsedNotEvaluable(
            ParsedStep fromStep, ParsedStep toStep, EvaluationErrorCode errorCode, String detail) {
        boolean fromFailed = fromStep.getState() == ParsedStep.State.PARSED_NOT_EVALUABLE;
        boolean toFailed = toStep.getState() == ParsedStep.State.PARSED_NOT_EVALUABLE;
        DiagnosticSource source = fromFailed && toFailed ? DiagnosticSource.BOTH_STEPS
                : fromFailed ? DiagnosticSource.FROM_STEP
                : DiagnosticSource.TO_STEP;

        String msg = "PARSED_NOT_EVALUABLE в " + source.getDescription().toLowerCase()
                + ": " + errorCode + (detail.isEmpty() ? "" : " — " + detail);

        EvaluationErrorCode fromCode = fromFailed ? errorCode : null;
        EvaluationErrorCode toCode = toFailed ? errorCode : null;

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE,
                msg,
                source,
                Optional.empty(),
                Optional.ofNullable(errorCode),
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromCode),
                Optional.ofNullable(toCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для NOT_EVALUABLE из состояния PARSED_NOT_EVALUABLE в обоих шагах.
     */
    public static TransitionDiagnostic stepParsedNotEvaluableBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            EvaluationErrorCode fromErrorCode, EvaluationErrorCode toErrorCode, String detail) {
        String msg = "PARSED_NOT_EVALUABLE в обоих шагах: from=" + fromErrorCode + ", to=" + toErrorCode
                + (detail.isEmpty() ? "" : " — " + detail);

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE,
                msg,
                DiagnosticSource.BOTH_STEPS,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromErrorCode),
                Optional.ofNullable(toErrorCode),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }


    /**
     * Создаёт диагностику для смешанных состояний:
     * один шаг PARSE_FAILED, другой PARSED_NOT_EVALUABLE.
     * Сохраняет все доступные категории ошибок обоих шагов.
     * Источник: BOTH_STEPS (так как ошибки есть в обоих шагах).
     * Основной диагностический код: NE_STEP_PARSE_FAILED (PARSE_FAILED имеет приоритет).
     */
    public static TransitionDiagnostic stepParseFailedAndNotEvaluable(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode fromStudentError,
            VerificationInputErrorCode fromReferenceError,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode fromEvalError,
            ExpressionStudentErrorCode toStudentError,
            VerificationInputErrorCode toReferenceError,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode toEvalError,
            String detail) {
        String msg = "PARSE_FAILED и PARSED_NOT_EVALUABLE: fromStep=" 
                + (fromStudentError != null ? fromStudentError.name() 
                    : fromReferenceError != null ? fromReferenceError.name() 
                    : fromEvalError != null ? fromEvalError.name() : "OK")
                + ", toStep=" 
                + (toStudentError != null ? toStudentError.name() 
                    : toReferenceError != null ? toReferenceError.name() 
                    : toEvalError != null ? toEvalError.name() : "OK")
                + (detail.isEmpty() ? "" : " — " + detail);

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_STEP_PARSE_FAILED,
                msg,
                DiagnosticSource.BOTH_STEPS,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.ofNullable(fromEvalError), Optional.ofNullable(toEvalError),
                Optional.ofNullable(fromStudentError), Optional.ofNullable(toStudentError),
                Optional.ofNullable(fromReferenceError), Optional.ofNullable(toReferenceError),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для NOT_EVALUABLE из результата EquivalenceEngine.
     */
    public static TransitionDiagnostic equivalenceNotEvaluable(
            ParsedStep fromStep, ParsedStep toStep, String detail) {
        return new TransitionDiagnostic(
                TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE,
                "NOT_EVALUABLE в EquivalenceEngine: " + detail,
                DiagnosticSource.EQUIVALENCE_ENGINE,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для UNSUPPORTED: ни одно правило не совпало.
     */
    public static TransitionDiagnostic noMatchingRule(
            ParsedStep fromStep, ParsedStep toStep) {
        return new TransitionDiagnostic(
                TransitionDiagnosticCode.US_NO_MATCHING_RULE,
                "Преобразование не соответствует ни одному поддерживаемому педагогическому правилу",
                DiagnosticSource.TRANSITION_MATCHER,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для UNSUPPORTED: правило имеет статус LIMITED.
     */
    public static TransitionDiagnostic ruleLimited(
            ParsedStep fromStep, ParsedStep toStep, TransitionRule rule, RuleSupportStatus status) {
        String msg = "Правило " + rule.name() + " (" + rule.getCode() + ") имеет статус " + status
                + " (ограниченная поддержка: требует уточнения AST/ОДЗ/уравнений)";

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.US_RULE_LIMITED,
                msg,
                DiagnosticSource.TRANSFORMATION_RULE_REGISTRY,
                Optional.of(rule),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для UNSUPPORTED: правило классифицировано как RESERVED (OTHER).
     * Используется только при явном предъявлении OTHER или защитной проверкой реестра;
     * матчер не порождает RESERVED автоматически.
     */
    public static TransitionDiagnostic ruleReserved(
            ParsedStep fromStep, ParsedStep toStep, TransitionRule rule) {
        String msg = "Правило " + rule.name() + " (" + rule.getCode()
                + ") зарезервировано (не является педагогическим правилом)";

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.US_RULE_RESERVED,
                msg,
                DiagnosticSource.TRANSFORMATION_RULE_REGISTRY,
                Optional.of(rule),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для UNSUPPORTED: выражения идентичны.
     */
    public static TransitionDiagnostic identicalExpressions(
            ParsedStep fromStep, ParsedStep toStep) {
        return new TransitionDiagnostic(
                TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS,
                "Выражения идентичны — это не переход",
                DiagnosticSource.TRANSITION_MATCHER,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для INVALID: значения не эквивалентны.
     */
    public static TransitionDiagnostic equivalenceNotEqual(
            ParsedStep fromStep, ParsedStep toStep, TransitionRule rule) {
        String msg = "Правило " + rule.name() + " (" + rule.getCode()
                + "): математические значения не эквивалентны (NOT_EQUAL)";

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL,
                msg,
                DiagnosticSource.EQUIVALENCE_ENGINE,
                Optional.of(rule),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    /**
     * Создаёт диагностику для VALID: переход допустим.
     */
    public static TransitionDiagnostic valid(
            ParsedStep fromStep, ParsedStep toStep, TransitionRule rule) {
        String msg = "Переход допустим: правило " + rule.name() + " (" + rule.getCode()
                + ") применено корректно, значения эквивалентны";

        return new TransitionDiagnostic(
                TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT,
                msg,
                DiagnosticSource.TRANSITION_VALIDATOR,
                Optional.of(rule),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(),
                fromStep.getNormalizedExpression(),
                toStep.getNormalizedExpression());
    }

    // ==================== GETTERS ====================

    public TransitionDiagnosticCode getCode() {
        return code;
    }

    public String getMessage() {
        return message;
    }

    public DiagnosticSource getSource() {
        return source;
    }

    public Optional<TransitionRule> getRelatedRule() {
        return relatedRule;
    }

    public Optional<EvaluationErrorCode> getEvaluationErrorCode() {
        return evaluationErrorCode;
    }

    public Optional<ExpressionStudentErrorCode> getStudentErrorCode() {
        return studentErrorCode;
    }

    public Optional<VerificationInputErrorCode> getReferenceErrorCode() {
        return referenceErrorCode;
    }

    // Both-steps getters
    public Optional<EvaluationErrorCode> getFromEvaluationErrorCode() {
        return fromEvaluationErrorCode;
    }

    public Optional<EvaluationErrorCode> getToEvaluationErrorCode() {
        return toEvaluationErrorCode;
    }

    public Optional<ExpressionStudentErrorCode> getFromStudentErrorCode() {
        return fromStudentErrorCode;
    }

    public Optional<ExpressionStudentErrorCode> getToStudentErrorCode() {
        return toStudentErrorCode;
    }

    public Optional<VerificationInputErrorCode> getFromReferenceErrorCode() {
        return fromReferenceErrorCode;
    }

    public Optional<VerificationInputErrorCode> getToReferenceErrorCode() {
        return toReferenceErrorCode;
    }

    public String getFromStepExpression() {
        return fromStepExpression;
    }

    public String getToStepExpression() {
        return toStepExpression;
    }

    /**
     * Возвращает краткое строковое представление для логирования.
     */
    public String toLogString() {
        return String.format("[%s] %s (from: %s, to: %s)",
                code.getCode(), message, fromStepExpression, toStepExpression);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TransitionDiagnostic that)) return false;
        return code == that.code
                && message.equals(that.message)
                && source == that.source
                && relatedRule.equals(that.relatedRule)
                && evaluationErrorCode.equals(that.evaluationErrorCode)
                && studentErrorCode.equals(that.studentErrorCode)
                && referenceErrorCode.equals(that.referenceErrorCode)
                && fromEvaluationErrorCode.equals(that.fromEvaluationErrorCode)
                && toEvaluationErrorCode.equals(that.toEvaluationErrorCode)
                && fromStudentErrorCode.equals(that.fromStudentErrorCode)
                && toStudentErrorCode.equals(that.toStudentErrorCode)
                && fromReferenceErrorCode.equals(that.fromReferenceErrorCode)
                && toReferenceErrorCode.equals(that.toReferenceErrorCode)
                && fromStepExpression.equals(that.fromStepExpression)
                && toStepExpression.equals(that.toStepExpression);
    }

    @Override
    public int hashCode() {
        return Objects.hash(code, message, source, relatedRule, evaluationErrorCode,
                studentErrorCode, referenceErrorCode, fromEvaluationErrorCode, toEvaluationErrorCode,
                fromStudentErrorCode, toStudentErrorCode, fromReferenceErrorCode, toReferenceErrorCode,
                fromStepExpression, toStepExpression);
    }

    @Override
    public String toString() {
        return "TransitionDiagnostic{" +
                "code=" + code +
                ", message='" + message + '\'' +
                ", source=" + source +
                ", relatedRule=" + relatedRule +
                ", fromStepExpression='" + fromStepExpression + '\'' +
                ", toStepExpression='" + toStepExpression + '\'' +
                '}';
    }

    /**
     * Источник диагностической информации.
     */
    public enum DiagnosticSource {
        /** Источник: fromStep (предыдущий шаг). */
        FROM_STEP("предыдущий шаг"),
        /** Источник: toStep (следующий шаг). */
        TO_STEP("следующий шаг"),
        /** Источник: оба шага. */
        BOTH_STEPS("оба шага"),
        /** Источник: TransitionMatcher (структурный матчер). */
        TRANSITION_MATCHER("структурный матчер"),
        /** Источник: TransformationRuleRegistry (реестр правил). */
        TRANSFORMATION_RULE_REGISTRY("реестр правил"),
        /** Источник: EquivalenceEngine (движок эквивалентности). */
        EQUIVALENCE_ENGINE("движок эквивалентности"),
        /** Источник: TransitionValidator (координатор валидации). */
        TRANSITION_VALIDATOR("координатор валидации");

        private final String description;

        DiagnosticSource(String description) {
            this.description = description;
        }

        public String getDescription() {
            return description;
        }
    }
}
