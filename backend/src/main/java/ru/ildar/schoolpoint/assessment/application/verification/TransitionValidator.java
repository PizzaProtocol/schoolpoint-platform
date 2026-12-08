package ru.ildar.schoolpoint.assessment.application.verification;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.StepTransition;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleMetadata;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;

import java.util.Objects;

/**
 * Координирует проверку педагогического перехода между двумя {@link ParsedStep}.
 *
 * <p>Отвечает за оркестрацию процесса проверки перехода, не дублируя ответственность
 * компонентов:
 * <ul>
 *   <li>Корректность и вычислимость шагов — через состояние {@link ParsedStep}
 *       и переданный {@link ResourceGuard};</li>
 *   <li>Структурное соответствие правилу — через {@link TransitionMatcher};</li>
 *   <li>Статус поддержки правила — через {@link TransformationRuleRegistry};</li>
 *   <li>Математическая эквивалентность значений — через {@link EquivalenceEngine};</li>
 *   <li>Формирование результата — {@link StepTransition} с раздельным сохранением
 *       результата эквивалентности и педагогической классификации.</li>
 * </ul>
 *
 * <p>Логика классификации (порядок строго важен):
 * <ol>
 *   <li><b>TECHNICAL_FAILURE</b>: любой из шагов в состоянии {@link ParsedStep.State#TECHNICAL_FAILURE}
 *       (с небюджетной причиной) или {@link EquivalenceEngine.EquivalenceResult#TECHNICAL_FAILURE};
 *       не маскируется под другие результаты.</li>
 *   <li><b>TECHNICAL_FAILURE / BUDGET_EXHAUSTED</b>: исчерпание бюджета или лимитов бит
 *       в шаге или в {@link EquivalenceEngine.EquivalenceResult#BUDGET_EXHAUSTED};
 *       классифицируется как TECHNICAL_FAILURE с кодом TF_BUDGET_EXHAUSTED.</li>
 *   <li><b>NOT_EVALUABLE</b>: любой из шагов в состоянии {@link ParsedStep.State#PARSE_FAILED}
 *       или {@link ParsedStep.State#PARSED_NOT_EVALUABLE}, или {@link EquivalenceEngine.EquivalenceResult#NOT_EVALUABLE}
 *       для шагов, у которых нет этих состояний.</li>
 *   <li><b>UNSUPPORTED</b>: {@link TransitionMatcher} вернул {@link TransitionMatcher.MatchResult} типа NO_MATCH
 *       (нет структурного соответствия), LIMITED (правило найдено, но статус LIMITED),
 *       либо защитная проверка реестра обнаружила статус RESERVED (OTHER).
 *       Матчер не порождает RESERVED автоматически.</li>
 *   <li><b>VALID</b>: правило идентифицировано (ACTIVE), активно поддерживается реестром
 *       (только {@link RuleSupportStatus#IMPLEMENTED}), и {@link EquivalenceEngine}
 *       вернул {@link EquivalenceEngine.EquivalenceResult#EQUAL}.
 *       {@link RuleSupportStatus#MATHEMATICALLY_VALID} не означает активную поддержку.</li>
 *   <li><b>INVALID</b>: правило идентифицировано (ACTIVE) и активно поддерживается
 *       (только {@link RuleSupportStatus#IMPLEMENTED}), но {@link EquivalenceEngine}
 *       вернул {@link EquivalenceEngine.EquivalenceResult#NOT_EQUAL}.</li>
 * </ol>
 *
 * <p>Потокобезопасен (stateless), все зависимости переданы через конструктор.
 */
@Component
public final class TransitionValidator {

    private final TransitionMatcher matcher;
    private final TransformationRuleRegistry ruleRegistry;
    private final EquivalenceEngine equivalenceEngine;

    public TransitionValidator(TransitionMatcher matcher,
                               TransformationRuleRegistry ruleRegistry,
                               EquivalenceEngine equivalenceEngine) {
        this.matcher = Objects.requireNonNull(matcher, "matcher");
        this.ruleRegistry = Objects.requireNonNull(ruleRegistry, "ruleRegistry");
        this.equivalenceEngine = Objects.requireNonNull(equivalenceEngine, "equivalenceEngine");
    }

    /**
     * Проверяет педагогический переход от {@code fromStep} к {@code toStep}
     * с использованием переданного {@link ResourceGuard} для проверки эквивалентности.
     *
     * @param fromStep предыдущий шаг (не null)
     * @param toStep следующий шаг (не null)
     * @param guard общий ресурсный гард для проверки эквивалентности (не null)
     * @return результат перехода с педагогической классификацией и результатом эквивалентности
     */
    public StepTransition validate(ParsedStep fromStep, ParsedStep toStep, ResourceGuard guard) {
        Objects.requireNonNull(fromStep, "fromStep");
        Objects.requireNonNull(toStep, "toStep");
        Objects.requireNonNull(guard, "guard");

        // 1. Проверка технических сбоев в самих шагах (TECHNICAL_FAILURE) — приоритет 1
        if (fromStep.isTechnicalFailure() || toStep.isTechnicalFailure()) {
            EquivalenceEngine.EquivalenceResult eqResult = equivalenceEngine.check(fromStep, toStep, guard);
            return createTechnicalFailureFromSteps(fromStep, toStep, eqResult);
        }

        // 2. Проверка конкретных состояний шагов (NOT_EVALUABLE) — приоритет 2
        // Проверяем ПЕРЕД вызовом EquivalenceEngine, чтобы сохранить конкретные коды ошибок
        StepTransition notEvaluatableResult = checkStepStatesForNotEvaluatable(fromStep, toStep);
        if (notEvaluatableResult != null) {
            // Получаем результат эквивалентности для сохранения в StepTransition
            EquivalenceEngine.EquivalenceResult eqResult = equivalenceEngine.check(fromStep, toStep, guard);
            // Сначала обрабатываем технические сбои от EquivalenceEngine
            if (eqResult == EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE) {
                return StepTransition.technicalFailureEquivalence(fromStep, toStep, eqResult);
            }
            if (eqResult == EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED) {
                return StepTransition.technicalFailureBudgetExhausted(fromStep, toStep, eqResult);
            }
            // Пересоздаём с правильным equivalenceResult через публичный фабричный метод
            return StepTransition.withEquivalenceResult(notEvaluatableResult, eqResult);
        }

        // 3. Проверка математической эквивалентности через EquivalenceEngine
        EquivalenceEngine.EquivalenceResult equivalenceResult = equivalenceEngine.check(fromStep, toStep, guard);

        // 4. Обработка результатов эквивалентности, требующих немедленного возврата
        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE) {
            return StepTransition.technicalFailureEquivalence(fromStep, toStep, equivalenceResult);
        }

        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED) {
            return StepTransition.technicalFailureBudgetExhausted(fromStep, toStep, equivalenceResult);
        }

        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE) {
            // NOT_EVALUABLE от EquivalenceEngine для шагов, не имеющих PARSE_FAILED/PARSED_NOT_EVALUABLE
            return StepTransition.notEvaluatableEquivalence(fromStep, toStep, equivalenceResult);
        }

        // 5. Структурное сопоставление правила через TransitionMatcher
        TransitionMatcher.MatchResult matchResult = matcher.match(fromStep, toStep);

        if (matchResult.isNoMatch()) {
            // Правило не распознано (в том числе идентичные выражения)
            if (areExpressionsIdentical(fromStep, toStep)) {
                return StepTransition.unsupportedIdentical(fromStep, toStep, equivalenceResult);
            }
            return StepTransition.unsupported(fromStep, toStep, equivalenceResult);
        }

        if (matchResult.isLimited()) {
            // Правило найдено структурно, но имеет статус LIMITED
            return StepTransition.unsupportedLimited(
                    fromStep, toStep, matchResult.getRule().get(), equivalenceResult);
        }

        // matchResult.isActive() — правило активно поддерживается
        TransitionRule matchedRule = matchResult.getRule().get();

        // 6. Дополнительная проверка статуса поддержки через реестр (защитная)
        RuleMetadata metadata = ruleRegistry.getMetadata(matchedRule);
        if (metadata == null || !metadata.isActivelySupported()) {
            // Не должно случиться для ACTIVE матчера, но на случай расхождений
            if (metadata != null && metadata.getSupportStatus() == RuleSupportStatus.LIMITED) {
                return StepTransition.unsupportedLimited(fromStep, toStep, matchedRule, equivalenceResult);
            } else if (metadata != null && metadata.getSupportStatus() == RuleSupportStatus.RESERVED) {
                return StepTransition.unsupportedReserved(fromStep, toStep, matchedRule, equivalenceResult);
            }
            return StepTransition.unsupported(fromStep, toStep, equivalenceResult);
        }

        // 7. Правило активно поддерживается — классификация на основе эквивалентности.
        //    На этом шаге остались только EQUAL или NOT_EQUAL: остальные результаты
        //    обработаны выше. Явная проверка защищает от будущих расширений EquivalenceResult.
        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.EQUAL) {
            return StepTransition.valid(fromStep, toStep, matchedRule, equivalenceResult);
        }
        if (equivalenceResult == EquivalenceEngine.EquivalenceResult.NOT_EQUAL) {
            return StepTransition.invalid(fromStep, toStep, matchedRule, equivalenceResult);
        }
        throw new IllegalStateException(
                "Unexpected equivalence result after rule matching: " + equivalenceResult);
    }

    /**
     * Создаёт TECHNICAL_FAILURE с сохранением кодов ошибок от обоих шагов.
     *
     * <p>Если причина технического сбоя шага — исчерпание бюджета или лимитов бит
     * ({@link EquivalenceEngine#isBudgetExhaustion}), используется код TF_BUDGET_EXHAUSTED.
     * Небюджетные технические сбои используют TF_STEP_TECHNICAL_FAILURE.
     */
    private StepTransition createTechnicalFailureFromSteps(ParsedStep fromStep, ParsedStep toStep,
                                                            EquivalenceEngine.EquivalenceResult eqResult) {
        boolean fromFailed = fromStep.isTechnicalFailure();
        boolean toFailed = toStep.isTechnicalFailure();
        boolean fromBudget = fromFailed && EquivalenceEngine.isBudgetExhaustion(fromStep.getEvaluationErrorCode());
        boolean toBudget = toFailed && EquivalenceEngine.isBudgetExhaustion(toStep.getEvaluationErrorCode());

        if (fromFailed && toFailed) {
            if (fromBudget && toBudget) {
                return StepTransition.technicalFailureBudgetExhaustedBothSteps(
                        fromStep, toStep,
                        fromStep.getEvaluationErrorCode(),
                        toStep.getEvaluationErrorCode(),
                        eqResult);
            }
            // Смешанная или небюджетная причина — сохраняем оба кода как общий технический сбой.
            return StepTransition.technicalFailureBothSteps(
                    fromStep, toStep,
                    fromStep.getEvaluationErrorCode(),
                    toStep.getEvaluationErrorCode(),
                    eqResult);
        }

        if (fromFailed) {
            if (fromBudget) {
                return StepTransition.technicalFailureBudgetExhaustedStep(
                        fromStep, toStep, fromStep.getEvaluationErrorCode(), eqResult);
            }
            return StepTransition.technicalFailureStep(
                    fromStep, toStep, fromStep.getEvaluationErrorCode(), eqResult);
        }

        if (toBudget) {
            return StepTransition.technicalFailureBudgetExhaustedStep(
                    fromStep, toStep, toStep.getEvaluationErrorCode(), eqResult);
        }
        return StepTransition.technicalFailureStep(
                fromStep, toStep, toStep.getEvaluationErrorCode(), eqResult);
    }

    /**
     * Проверяет состояния шагов на PARSE_FAILED и PARSED_NOT_EVALUABLE.
     * Возвращает StepTransition с правильной диагностикой, но с placeholder equivalenceResult.
     * equivalenceResult будет заменён в вызывающем коде через публичный фабричный метод.
     * 
     * Корректно обрабатывает все 8 комбинаций состояний шагов с правильными источниками диагностики.
     */
    private StepTransition checkStepStatesForNotEvaluatable(ParsedStep fromStep, ParsedStep toStep) {
        ParsedStep.State fromState = fromStep.getState();
        ParsedStep.State toState = toStep.getState();
        
        boolean fromPF = fromState == ParsedStep.State.PARSE_FAILED;
        boolean toPF = toState == ParsedStep.State.PARSE_FAILED;
        boolean fromNE = fromState == ParsedStep.State.PARSED_NOT_EVALUABLE;
        boolean toNE = toState == ParsedStep.State.PARSED_NOT_EVALUABLE;

        // 1. Оба PARSE_FAILED
        if (fromPF && toPF) {
            return StepTransition.notEvaluatableParseFailedBothSteps(
                    fromStep, toStep,
                    fromStep.getStudentErrorCode(),
                    toStep.getStudentErrorCode(),
                    fromStep.getReferenceErrorCode(),
                    toStep.getReferenceErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 2. Только fromStep PARSE_FAILED
        if (fromPF && !toPF && !toNE) {
            return StepTransition.notEvaluatableParseFailed(
                    fromStep, toStep,
                    fromStep.getStudentErrorCode(),
                    fromStep.getReferenceErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 3. Только toStep PARSE_FAILED
        if (!fromPF && !fromNE && toPF) {
            return StepTransition.notEvaluatableParseFailed(
                    fromStep, toStep,
                    toStep.getStudentErrorCode(),
                    toStep.getReferenceErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 4. Оба PARSED_NOT_EVALUABLE
        if (fromNE && toNE) {
            return StepTransition.notEvaluatableParsedNotEvaluableBothSteps(
                    fromStep, toStep,
                    fromStep.getEvaluationErrorCode(),
                    toStep.getEvaluationErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 5. Только fromStep PARSED_NOT_EVALUABLE
        if (fromNE && !toNE && !toPF) {
            return StepTransition.notEvaluatableParsedNotEvaluable(
                    fromStep, toStep,
                    fromStep.getEvaluationErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 6. Только toStep PARSED_NOT_EVALUABLE
        if (!fromNE && !fromPF && toNE) {
            return StepTransition.notEvaluatableParsedNotEvaluable(
                    fromStep, toStep,
                    toStep.getEvaluationErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 7. fromStep PARSE_FAILED, toStep PARSED_NOT_EVALUABLE (смешанные)
        if (fromPF && toNE) {
            // PARSE_FAILED имеет приоритет для источника диагностики, но сохраняем ошибки обоих
            // Используем специальную фабрику для смешанного состояния
            return StepTransition.notEvaluatableMixedStates(
                    fromStep, toStep,
                    fromStep.getStudentErrorCode(),
                    fromStep.getReferenceErrorCode(),
                    null, // fromStep не имеет evaluation error (PARSE_FAILED)
                    null, // toStep не имеет student error (PARSED_NOT_EVALUABLE)
                    null, // toStep не имеет reference error (PARSED_NOT_EVALUABLE)
                    toStep.getEvaluationErrorCode(),
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        // 8. fromStep PARSED_NOT_EVALUABLE, toStep PARSE_FAILED (смешанные)
        if (fromNE && toPF) {
            return StepTransition.notEvaluatableMixedStates(
                    fromStep, toStep,
                    null, // fromStep не имеет student error (PARSED_NOT_EVALUABLE)
                    null, // fromStep не имеет reference error (PARSED_NOT_EVALUABLE)
                    fromStep.getEvaluationErrorCode(),
                    toStep.getStudentErrorCode(),
                    toStep.getReferenceErrorCode(),
                    null, // toStep не имеет evaluation error (PARSE_FAILED)
                    EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);
        }

        return null; // нет состояний PARSE_FAILED/PARSED_NOT_EVALUABLE
    }

    private boolean areExpressionsIdentical(ParsedStep fromStep, ParsedStep toStep) {
        if (!fromStep.hasAst() || !toStep.hasAst()) {
            return false;
        }
        return TransitionMatcher.astStructuralEquals(fromStep.getAst(), toStep.getAst());
    }
}
