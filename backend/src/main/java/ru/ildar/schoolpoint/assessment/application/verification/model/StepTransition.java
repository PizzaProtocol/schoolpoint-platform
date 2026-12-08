package ru.ildar.schoolpoint.assessment.application.verification.model;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;

import java.util.Objects;
import java.util.Optional;

/**
 * Модель педагогического перехода между двумя шагами решения.
 *
 * <p>Связывает предыдущий шаг ({@code fromStep}) и следующий шаг ({@code toStep})
 * с результатом проверки перехода ({@link TransitionResult}), идентифицированным
 * правилом ({@link TransitionRule}) и структурированной диагностикой.
 *
 * <p>Не дублирует данные {@link ParsedStep} — хранит только ссылки на шаги.
 * Результат проверки математической эквивалентности выражений (равенство рациональных значений)
 * предоставляется внешним компонентом {@link EquivalenceEngine} в виде {@link EquivalenceEngine.EquivalenceResult};
 * данная модель отвечает только за педагогическую классификацию перехода.
 * <p>
 * <b>Границы ответственности:</b>
 * <ul>
 *   <li>{@code EquivalenceEngine.EquivalenceResult} отражает только результат сравнения рациональных значений
 *       выражений через {@link EquivalenceEngine} (Stage 6.5.1). Он не проверяет сохранение множества решений
 *       уравнений/неравенств и не подменяет проверку педагогической допустимости перехода ({@link TransitionResult}).</li>
 *   <li>Педагогическая допустимость (VALID/INVALID/...) определяется отдельно на основе идентифицированного правила.</li>
 * </ul>
 */
public final class StepTransition {

    private final ParsedStep fromStep;
    private final ParsedStep toStep;
    private final TransitionResult result;
    private final TransitionRule appliedRule;
    private final TransitionDiagnostic diagnostic;
    private final EquivalenceEngine.EquivalenceResult equivalenceResult;

    private StepTransition(
            ParsedStep fromStep,
            ParsedStep toStep,
            TransitionResult result,
            TransitionRule appliedRule,
            TransitionDiagnostic diagnostic,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        this.fromStep = Objects.requireNonNull(fromStep, "fromStep must not be null");
        this.toStep = Objects.requireNonNull(toStep, "toStep must not be null");
        this.result = Objects.requireNonNull(result, "result must not be null");
        this.appliedRule = appliedRule; // может быть null для INVALID/UNSUPPORTED/NOT_EVALUABLE/TECHNICAL_FAILURE
        this.diagnostic = Objects.requireNonNull(diagnostic, "diagnostic must not be null");
        this.equivalenceResult = Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");

        // Проверки согласованности (ISSUE-5)
        validateConsistency();
    }

    /**
     * Проверяет согласованность результата с equivalenceResult и правилом.
     */
    private void validateConsistency() {
        // VALID требует EQUAL
        if (result == TransitionResult.VALID) {
            if (equivalenceResult != EquivalenceEngine.EquivalenceResult.EQUAL) {
                throw new IllegalArgumentException(
                        "VALID transition requires EquivalenceResult.EQUAL, got " + equivalenceResult);
            }
            if (appliedRule == null) {
                throw new IllegalArgumentException("VALID transition requires non-null appliedRule");
            }
            if (appliedRule == TransitionRule.OTHER) {
                throw new IllegalArgumentException("VALID transition must not have OTHER rule");
            }
        }

        // INVALID требует NOT_EQUAL
        if (result == TransitionResult.INVALID) {
            if (equivalenceResult != EquivalenceEngine.EquivalenceResult.NOT_EQUAL) {
                throw new IllegalArgumentException(
                        "INVALID transition requires EquivalenceResult.NOT_EQUAL, got " + equivalenceResult);
            }
            if (appliedRule != null) {
                throw new IllegalArgumentException("INVALID transition must have null appliedRule (rule in diagnostic)");
            }
        }

        // UNSUPPORTED, NOT_EVALUABLE, TECHNICAL_FAILURE не должны иметь appliedRule
        if (result == TransitionResult.UNSUPPORTED
                || result == TransitionResult.NOT_EVALUABLE
                || result == TransitionResult.TECHNICAL_FAILURE) {
            if (appliedRule != null) {
                throw new IllegalArgumentException(
                        result + " transition must have null appliedRule");
            }
        }
    }

    /**
     * Проверяет, что equivalenceResult не является техническим результатом EquivalenceEngine.
     * TECHNICAL_FAILURE и BUDGET_EXHAUSTED должны создаваться только через dedicated
     * technicalFailure*() фабрики.
     */
    private static void rejectTechnicalEquivalenceResult(
            EquivalenceEngine.EquivalenceResult equivalenceResult, String factoryName) {
        Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");
        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE ||
                equivalenceResult == EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED) {
            throw new IllegalArgumentException(
                    factoryName + " не допускает TECHNICAL_FAILURE/BUDGET_EXHAUSTED, got " + equivalenceResult +
                            ". Используйте технические фабрики technicalFailureEquivalence() или " +
                            "technicalFailureBudgetExhausted().");
        }
    }

    // ==================== FACTORY METHODS ====================

    /**
     * Создаёт успешный переход с идентифицированным правилом.
     *
     * @param fromStep предыдущий шаг (не null)
     * @param toStep следующий шаг (не null)
     * @param rule применённое педагогическое правило (не null и не {@link TransitionRule#OTHER})
     * @param equivalenceResult результат проверки эквивалентности (должен быть EQUAL)
     * @return экземпляр перехода с результатом {@link TransitionResult#VALID}
     * @throws IllegalArgumentException если rule == OTHER или equivalenceResult != EQUAL
     */
    public static StepTransition valid(ParsedStep fromStep, ParsedStep toStep, TransitionRule rule,
                                        EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(rule, "rule must not be null for VALID transition");
        if (rule == TransitionRule.OTHER) {
            throw new IllegalArgumentException("rule must not be OTHER for VALID transition");
        }
        if (equivalenceResult != EquivalenceEngine.EquivalenceResult.EQUAL) {
            throw new IllegalArgumentException("VALID transition requires EquivalenceResult.EQUAL");
        }
        TransitionDiagnostic diagnostic = TransitionDiagnostic.valid(fromStep, toStep, rule);
        return new StepTransition(
                fromStep, toStep, TransitionResult.VALID, rule, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт недопустимый переход (правило нарушено или не применимо).
     *
     * @param fromStep предыдущий шаг (не null)
     * @param toStep следующий шаг (не null)
     * @param rule нарушенное/неприменимое правило (для диагностики; не null и не {@link TransitionRule#OTHER})
     * @param equivalenceResult результат проверки эквивалентности (должен быть NOT_EQUAL)
     * @return экземпляр перехода с результатом {@link TransitionResult#INVALID}
     * @throws IllegalArgumentException если rule == OTHER или equivalenceResult != NOT_EQUAL
     */
    public static StepTransition invalid(ParsedStep fromStep, ParsedStep toStep, TransitionRule rule,
                                          EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(rule, "rule must not be null for INVALID transition");
        if (rule == TransitionRule.OTHER) {
            throw new IllegalArgumentException("rule must not be OTHER for INVALID transition");
        }
        if (equivalenceResult != EquivalenceEngine.EquivalenceResult.NOT_EQUAL) {
            throw new IllegalArgumentException("INVALID transition requires EquivalenceResult.NOT_EQUAL");
        }
        TransitionDiagnostic diagnostic = TransitionDiagnostic.equivalenceNotEqual(fromStep, toStep, rule);
        return new StepTransition(
                fromStep, toStep, TransitionResult.INVALID, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с неподдерживаемым/неизвестным преобразованием (нет правила).
     */
    public static StepTransition unsupported(ParsedStep fromStep, ParsedStep toStep,
                                              EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "unsupported()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.noMatchingRule(fromStep, toStep);
        return new StepTransition(
                fromStep, toStep, TransitionResult.UNSUPPORTED, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с резервным правилом (OTHER).
     */
    public static StepTransition unsupportedReserved(ParsedStep fromStep, ParsedStep toStep, TransitionRule rule,
                                                      EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "unsupportedReserved()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.ruleReserved(fromStep, toStep, rule);
        return new StepTransition(
                fromStep, toStep, TransitionResult.UNSUPPORTED, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с идентичными выражениями.
     */
    public static StepTransition unsupportedIdentical(ParsedStep fromStep, ParsedStep toStep,
                                                       EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "unsupportedIdentical()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.identicalExpressions(fromStep, toStep);
        return new StepTransition(
                fromStep, toStep, TransitionResult.UNSUPPORTED, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с неподдерживаемым правилом (статус LIMITED).
     */
    public static StepTransition unsupportedLimited(ParsedStep fromStep, ParsedStep toStep, TransitionRule rule,
                                                     EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "unsupportedLimited()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.ruleLimited(
                fromStep, toStep, rule, ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus.LIMITED);
        return new StepTransition(
                fromStep, toStep, TransitionResult.UNSUPPORTED, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход, который невозможно вычислить из-за PARSE_FAILED в fromStep.
     */
    public static StepTransition notEvaluatableParseFailed(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode studentErrorCode,
            VerificationInputErrorCode referenceErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "notEvaluatableParseFailed()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepParseFailed(
                fromStep, toStep, studentErrorCode, referenceErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход, который невозможно вычислить из-за PARSE_FAILED в обоих шагах.
     */
    public static StepTransition notEvaluatableParseFailedBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode fromStudentErrorCode,
            ExpressionStudentErrorCode toStudentErrorCode,
            VerificationInputErrorCode fromReferenceErrorCode,
            VerificationInputErrorCode toReferenceErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "notEvaluatableParseFailedBothSteps()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepParseFailedBothSteps(
                fromStep, toStep,
                fromStudentErrorCode, toStudentErrorCode,
                fromReferenceErrorCode, toReferenceErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход, который невозможно вычислить из-за PARSED_NOT_EVALUABLE в fromStep.
     */
    public static StepTransition notEvaluatableParsedNotEvaluable(
            ParsedStep fromStep, ParsedStep toStep,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode evaluationErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "notEvaluatableParsedNotEvaluable()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepParsedNotEvaluable(
                fromStep, toStep, evaluationErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход, который невозможно вычислить из-за PARSED_NOT_EVALUABLE в обоих шагах.
     */
    public static StepTransition notEvaluatableParsedNotEvaluableBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode fromErrorCode,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode toErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "notEvaluatableParsedNotEvaluableBothSteps()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepParsedNotEvaluableBothSteps(
                fromStep, toStep, fromErrorCode, toErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }


    /**
     * Создаёт переход со смешанными состояниями:
     * один шаг PARSE_FAILED, другой PARSED_NOT_EVALUABLE.
     * Сохраняет все доступные категории ошибок обоих шагов.
     */
    public static StepTransition notEvaluatableMixedStates(
            ParsedStep fromStep, ParsedStep toStep,
            ExpressionStudentErrorCode fromStudentError,
            VerificationInputErrorCode fromReferenceError,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode fromEvalError,
            ExpressionStudentErrorCode toStudentError,
            VerificationInputErrorCode toReferenceError,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode toEvalError,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        rejectTechnicalEquivalenceResult(equivalenceResult, "notEvaluatableMixedStates()");
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepParseFailedAndNotEvaluable(
                fromStep, toStep,
                fromStudentError, fromReferenceError, fromEvalError,
                toStudentError, toReferenceError, toEvalError, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход, который невозможно вычислить (EquivalenceEngine NOT_EVALUABLE).
     */
    public static StepTransition notEvaluatableEquivalence(
            ParsedStep fromStep, ParsedStep toStep,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");
        if (equivalenceResult != EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE) {
            throw new IllegalArgumentException(
                    "notEvaluatableEquivalence() допускает только EquivalenceResult.NOT_EVALUABLE, got " + equivalenceResult);
        }
        TransitionDiagnostic diagnostic = TransitionDiagnostic.equivalenceNotEvaluable(fromStep, toStep, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.NOT_EVALUABLE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с небюджетным техническим сбоем в одном шаге.
     * Для исчерпания бюджета/лимитов бит используйте
     * {@link #technicalFailureBudgetExhaustedStep(ParsedStep, ParsedStep, EvaluationErrorCode, EquivalenceEngine.EquivalenceResult)}.
     */
    public static StepTransition technicalFailureStep(
            ParsedStep fromStep, ParsedStep toStep,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode errorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepTechnicalFailure(fromStep, toStep, errorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с небюджетным техническим сбоем в обоих шагах
     * (или смешанной причиной, если хотя бы один шаг не связан с бюджетом).
     * Для чисто бюджетного отказа используйте
     * {@link #technicalFailureBudgetExhaustedBothSteps(ParsedStep, ParsedStep, EvaluationErrorCode, EvaluationErrorCode, EquivalenceEngine.EquivalenceResult)}.
     */
    public static StepTransition technicalFailureBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode fromErrorCode,
            ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode toErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepTechnicalFailureBothSteps(
                fromStep, toStep, fromErrorCode, toErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с техническим сбоем из-за исчерпания бюджета/лимитов бит
     * в одном шаге. Диагностика использует источник FROM_STEP или TO_STEP,
     * в отличие от {@link #technicalFailureBudgetExhausted(ParsedStep, ParsedStep, EquivalenceEngine.EquivalenceResult)},
     * который относится к {@link EquivalenceEngine}.
     */
    public static StepTransition technicalFailureBudgetExhaustedStep(
            ParsedStep fromStep, ParsedStep toStep,
            EvaluationErrorCode errorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepBudgetExhausted(
                fromStep, toStep, errorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с техническим сбоем из-за исчерпания бюджета/лимитов бит
     * в обоих шагах.
     */
    public static StepTransition technicalFailureBudgetExhaustedBothSteps(
            ParsedStep fromStep, ParsedStep toStep,
            EvaluationErrorCode fromErrorCode,
            EvaluationErrorCode toErrorCode,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        TransitionDiagnostic diagnostic = TransitionDiagnostic.stepBudgetExhaustedBothSteps(
                fromStep, toStep, fromErrorCode, toErrorCode, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }


    /**
     * Создаёт переход с техническим сбоем в EquivalenceEngine.
     * Используется, когда {@link EquivalenceEngine} возвращает
     * {@link EquivalenceEngine.EquivalenceResult#TECHNICAL_FAILURE}
     * (небюджетный внутренний сбой движка эквивалентности).
     * Диагностика использует код {@link TransitionDiagnosticCode#TF_EQUIVALENCE_TECHNICAL_FAILURE}
     * и источник {@link DiagnosticSource#EQUIVALENCE_ENGINE}.
     */
    public static StepTransition technicalFailureEquivalence(
            ParsedStep fromStep, ParsedStep toStep,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");
        if (equivalenceResult != EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE) {
            throw new IllegalArgumentException(
                    "technicalFailureEquivalence requires EquivalenceResult.TECHNICAL_FAILURE, got " + equivalenceResult);
        }
        TransitionDiagnostic diagnostic = TransitionDiagnostic.equivalenceTechnicalFailure(fromStep, toStep, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }

    /**
     * Создаёт переход с техническим сбоем из-за исчерпания бюджета/лимитов бит
     * в EquivalenceEngine.
     * Используется, когда {@link EquivalenceEngine} возвращает
     * {@link EquivalenceEngine.EquivalenceResult#BUDGET_EXHAUSTED}.
     * Диагностика использует код {@link TransitionDiagnosticCode#TF_BUDGET_EXHAUSTED}
     * и источник {@link DiagnosticSource#EQUIVALENCE_ENGINE}.
     */
    public static StepTransition technicalFailureBudgetExhausted(
            ParsedStep fromStep, ParsedStep toStep,
            EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");
        if (equivalenceResult != EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED) {
            throw new IllegalArgumentException(
                    "technicalFailureBudgetExhausted requires EquivalenceResult.BUDGET_EXHAUSTED, got " + equivalenceResult);
        }
        TransitionDiagnostic diagnostic = TransitionDiagnostic.budgetExhausted(fromStep, toStep, "");
        return new StepTransition(
                fromStep, toStep, TransitionResult.TECHNICAL_FAILURE, null, diagnostic, equivalenceResult);
    }


    /**
     * Creates a copy of an existing StepTransition with a new EquivalenceResult.
     * Used when the actual equivalence result becomes known after initial creation
     * of the transition with a temporary (placeholder) result.
     *
     * @param transition the original transition (not null)
     * @param equivalenceResult the new equivalence result (not null)
     * @return a new StepTransition instance with updated equivalenceResult
     */
    public static StepTransition withEquivalenceResult(StepTransition transition,
                                                          EquivalenceEngine.EquivalenceResult equivalenceResult) {
        Objects.requireNonNull(transition, "transition must not be null");
        Objects.requireNonNull(equivalenceResult, "equivalenceResult must not be null");

        TransitionDiagnosticCode diagnosticCode = transition.diagnostic.getCode();
        TransitionResult diagnosticResult = diagnosticCode.getTransitionResult();

        // withEquivalenceResult предназначен только для NOT_EVALUABLE-переходов.
        // Все остальные категории (UNSUPPORTED, VALID, INVALID, TECHNICAL_FAILURE)
        // имеют свои dedicated фабричные методы и не поддерживают замену equivalenceResult.
        if (transition.result != TransitionResult.NOT_EVALUABLE ||
                diagnosticResult != TransitionResult.NOT_EVALUABLE) {
            throw new IllegalArgumentException(
                    "withEquivalenceResult поддерживает только NOT_EVALUABLE-переходы. " +
                            "Получен: result=" + transition.result + ", диагностика=" + diagnosticCode +
                            ". Используйте dedicated фабричный метод для соответствующей категории.");
        }

        // Допустимые EquivalenceResult для NOT_EVALUABLE-переходов:
        // EQUAL, NOT_EQUAL, NOT_EVALUABLE. TECHNICAL_FAILURE и BUDGET_EXHAUSTED
        // обрабатываются через technicalFailureEquivalence() / technicalFailureBudgetExhausted().
        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE ||
                equivalenceResult == EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED) {
            throw new IllegalArgumentException(
                    "withEquivalenceResult не допускает TECHNICAL_FAILURE/BUDGET_EXHAUSTED. " +
                            "Используйте technicalFailureEquivalence() или technicalFailureBudgetExhausted().");
        }

        return new StepTransition(
                transition.fromStep,
                transition.toStep,
                transition.result,
                transition.appliedRule,
                transition.diagnostic,
                equivalenceResult);
    }


    public ParsedStep getFromStep() {
        return fromStep;
    }

    public ParsedStep getToStep() {
        return toStep;
    }

    public TransitionResult getResult() {
        return result;
    }

    public Optional<TransitionRule> getAppliedRule() {
        return Optional.ofNullable(appliedRule);
    }

    public TransitionDiagnostic getDiagnostic() {
        return diagnostic;
    }

    /**
     * Устаревший текстовый доступ к диагностике.
     *
     * @deprecated используйте {@link #getDiagnostic()} и его геттеры.
     */
    @Deprecated
    public String getDiagnosticInfo() {
        return diagnostic == null ? "" : diagnostic.getMessage();
    }

    public EquivalenceEngine.EquivalenceResult getEquivalenceResult() {
        return equivalenceResult;
    }
    @Override
    public int hashCode() {
        return Objects.hash(fromStep, toStep, result, appliedRule, diagnostic, equivalenceResult);
    }

    @Override
    public String toString() {
        return "StepTransition{" +
                "fromStep=" + fromStep.getNormalizedExpression() +
                ", toStep=" + toStep.getNormalizedExpression() +
                ", result=" + result +
                ", appliedRule=" + appliedRule +
                ", diagnostic=" + diagnostic.getCode() +
                ", equivalenceResult=" + equivalenceResult +
                '}';
    }
}
