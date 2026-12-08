package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine;
import ru.ildar.schoolpoint.assessment.application.verification.StepNormalizer;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputErrorCode;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionTechnicalFailureException;
import ru.ildar.schoolpoint.math.fraction.FractionFormAnalyzer;
import ru.ildar.schoolpoint.math.fraction.CompoundEvaluationStatus;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationEngine;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationResult;

import java.util.List;
import java.util.logging.Logger;

/**
 * Реализация {@link ExpressionValidator} для проверки математических
 * ответов типа EXPRESSION в соответствии со спецификацией EXPRESSION v1.
 *
 * <p>Реализует логический алгоритм из §8.3 спецификации с использованием
 * Stage 6.5.1 компонентов:
 * <ol>
 *   <li>Проверка входного контракта ({@link InputContractValidator}).</li>
 *   <li>Нормализация эталона и ответа ученика через {@link StepNormalizer}
 *       в {@link ParsedStep} (разбор + точное вычисление за один проход).
 *       Каждый вызов {@link StepNormalizer} создаёт свой независимый {@link ResourceGuard}
 *       для бюджета нормализации (эталона — отдельно, ответа ученика — отдельно).</li>
 *   <li>Сравнение через {@link EquivalenceEngine} с отдельным {@link ResourceGuard}
 *       для бюджета операции сравнения (создаётся в {@code ExpressionValidatorImpl}
 *       и передаётся в {@link EquivalenceEngine#check}).</li>
 *   <li>Анализ форм дробей через {@link FractionFormAnalyzer} (side-channel,
 *       не влияет на математическую оценку).</li>
 *   <li>Педагогические рекомендации через {@link RecommendationEngine} (Этап 4,
 *       side-channel, не влияет на математическую оценку).</li>
 *   <li>Маппинг 5 результатов {@link EquivalenceEngine.EquivalenceResult}
 *       в 6 {@link ExpressionValidationStatus}.</li>
 * </ol>
 *
 * <p>Никогда не использует строковое сравнение для определения эквивалентности.
 * Не использует {@code float} или {@code double} для вычислений.
 * Классификация ошибок основана на типизированных состояниях {@link ParsedStep.State}.
 *
 * <p>Архитектура бюджетов: три независимых {@link ResourceGuard} —
 * нормализация эталона, нормализация ответа, сравнение.
 * Анализ форм дробей использует свой изолированный ResourceGuard (внутри Analyzer).
 * Нет единого общего бюджета всего pipeline.
 *
 * @see ExpressionValidator
 * @see ExpressionValidationRequest
 * @see ExpressionValidationResult
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
@Component
public class ExpressionValidatorImpl implements ExpressionValidator {

    private static final Logger LOG = Logger.getLogger(ExpressionValidatorImpl.class.getName());

    private final InputContractValidator contractValidator;
    private final StepNormalizer stepNormalizer;
    private final EquivalenceEngine equivalenceEngine;
    private final RecommendationEngine recommendationEngine;

    @Autowired
    public ExpressionValidatorImpl(
            InputContractValidator contractValidator,
            StepNormalizer stepNormalizer,
            EquivalenceEngine equivalenceEngine,
            RecommendationEngine recommendationEngine) {
        this.contractValidator = contractValidator;
        this.stepNormalizer = stepNormalizer;
        this.equivalenceEngine = equivalenceEngine;
        this.recommendationEngine = recommendationEngine != null ? recommendationEngine : RecommendationEngine.createDefault();
    }

    // Backward compatibility constructor (for tests that don't provide RecommendationEngine)
    public ExpressionValidatorImpl(
            InputContractValidator contractValidator,
            StepNormalizer stepNormalizer,
            EquivalenceEngine equivalenceEngine) {
        this(contractValidator, stepNormalizer, equivalenceEngine, null);
    }

    @Override
    public ExpressionValidationResult validate(ExpressionValidationRequest request) {
        // 1. Проверка входного контракта (§8.3, шаг 1-2)
        ExpressionValidationResult contractResult = contractValidator.validate(request);
        if (contractResult != null) {
            // Для contract errors анализ форм не нужен — возвращаем как есть
            return contractResult;
        }

        String correctAnswer = request.correctAnswer().trim();
        String studentAnswer = request.studentAnswer().trim();

        // 2. Нормализация эталона и ответа ученика через StepNormalizer
        // Каждый StepNormalizer создаёт свой ResourceGuard (факт архитектуры).
        // Для этапа сравнения создаётся отдельный ResourceGuard.
        ResourceGuard comparisonGuard = new ResourceGuard();

        ParsedStep referenceStep = stepNormalizer.normalizeCorrectAnswer(correctAnswer);
        ParsedStep studentStep = stepNormalizer.normalizeStudentStep(studentAnswer);

        // 2.5. Анализ форм дробей (side-channel, параллельно с EquivalenceEngine)
        // Не влияет на математическую оценку, не тратит бюджет EquivalenceEngine
        List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis = 
                analyzeFractionForms(studentStep);

        // 2.6. Педагогические рекомендации (Этап 4, side-channel)
        // Не влияет на математическую оценку
        RecommendationResult recommendations = recommendFractions(fractionFormAnalysis);

        // 3. Сравнение через EquivalenceEngine с бюджетом сравнения
        // EquivalenceEngine.check() перехватывает ResourceExhaustedException внутри
        // и возвращает BUDGET_EXHAUSTED / TECHNICAL_FAILURE через EquivalenceResult.
        EquivalenceEngine.EquivalenceResult equivalenceResult =
                equivalenceEngine.check(referenceStep, studentStep, comparisonGuard);

        // 4. Маппинг результата эквивалентности в статус валидации
        return mapEquivalenceResult(equivalenceResult, referenceStep, studentStep, fractionFormAnalysis, recommendations);
    }

    /**
     * Анализирует формы дробей в ответе ученика (side-channel).
     * 
     * <p>Вызывается после нормализации, параллельно с EquivalenceEngine.
     * Использует свой изолированный ResourceGuard внутри Analyzer.
     * Не влияет на математическую оценку, не тратит бюджет сравнения.
     * 
     * @param studentStep нормализованный шаг ученика (с AST, если разбор успешен)
     * @return список результатов анализа (может быть пустым)
     */
    private List<FractionFormAnalyzer.FractionAnalysisResult> analyzeFractionForms(ParsedStep studentStep) {
        // Анализируем только если есть AST (успешный разбор)
        if (!studentStep.hasAst()) {
            return List.of();
        }
        
        try {
            var results = FractionFormAnalyzer.analyze(studentStep.getAst());
            
            // Логирование для диагностики (не ошибки ответа)
            for (var result : results) {
                if (result instanceof FractionFormAnalyzer.NotAnalyzedFractionResult notAnalyzed) {
                    LOG.warning("FractionFormAnalyzer: node not analyzed — " + notAnalyzed.reason());
                } else if (result instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult compound) {
                    var status = compound.analysis().getStatus();
                    if (status == CompoundEvaluationStatus.BUDGET_EXHAUSTED) {
                        LOG.fine("FractionFormAnalyzer: compound fraction budget exhausted");
                    } else if (status == CompoundEvaluationStatus.TECHNICAL_FAILURE) {
                        LOG.warning("FractionFormAnalyzer: compound fraction technical failure");
                    }
                }
            }
            
            return results;
        } catch (Exception e) {
            // Analyzer не должен ломать pipeline — логируем и возвращаем пустой список
            LOG.warning("FractionFormAnalyzer unexpected error: " + e.getMessage());
            return List.of();
        }
    }

    /**
     * Генерирует педагогические рекомендации на основе анализа форм дробей (Этап 4).
     * 
     * <p>Side-channel: не влияет на математическую оценку.
     * 
     * @param fractionFormAnalysis результаты анализа форм дробей
     * @return RecommendationResult (может быть пустым)
     */
    private RecommendationResult recommendFractions(List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        try {
            return recommendationEngine.recommend(fractionFormAnalysis);
        } catch (Exception e) {
            // RecommendationEngine не должен ломать pipeline
            LOG.warning("RecommendationEngine unexpected error: " + e.getMessage());
            return RecommendationResult.empty();
        }
    }

    /**
     * Маппит 5 результатов EquivalenceEngine в 6 ExpressionValidationStatus.
     *
     * <p>Правила маппинга:
     * <ul>
     *   <li>{@code EQUAL} → {@code VERIFIED}</li>
     *   <li>{@code NOT_EQUAL} → {@code NOT_VERIFIED}</li>
     *   <li>{@code NOT_EVALUABLE} → классификация с приоритетом эталона:
     *       <ul>
     *         <li>Эталон {@code PARSE_FAILED} или {@code PARSED_NOT_EVALUABLE} → {@code INVALID_CONTRACT}</li>
     *         <li>Ученик {@code PARSE_FAILED} → {@code INVALID_SYNTAX} (кроме UNSUPPORTED_OPERATION → {@code NON_EVALUABLE})</li>
     *         <li>Ученик {@code PARSED_NOT_EVALUABLE} → {@code NON_EVALUABLE} (код из evaluationErrorCode)</li>
     *       </ul>
     *   </li>
     *   <li>{@code BUDGET_EXHAUSTED} → {@code TECHNICAL_FAILURE} (бросает Exception по OQ-17)</li>
     *   <li>{@code TECHNICAL_FAILURE} → {@code TECHNICAL_FAILURE} (бросает Exception по OQ-17)</li>
     * </ul>
     *
     * <p>Приоритет: эталон проверяется первым, так как без корректного эталона
     * сравнение невозможно.
     *
     * <p>Результат анализа форм дробей и рекомендации передаются в DTO как side-channel,
     * не влияя на статус валидации.
     */
    private ExpressionValidationResult mapEquivalenceResult(
            EquivalenceEngine.EquivalenceResult equivalenceResult,
            ParsedStep referenceStep,
            ParsedStep studentStep,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {

        return switch (equivalenceResult) {
            case EQUAL -> ExpressionValidationResult.verified(fractionFormAnalysis, recommendations);

            case NOT_EQUAL -> ExpressionValidationResult.notVerified(fractionFormAnalysis, recommendations);

            case NOT_EVALUABLE -> {
                // 1. Сначала проверяем эталон — приоритет по спецификации
                if (referenceStep.getState() == ParsedStep.State.PARSE_FAILED
                        || referenceStep.getState() == ParsedStep.State.PARSED_NOT_EVALUABLE) {
                    yield ExpressionValidationResult.invalidContract(
                            ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT,
                            buildReferenceDiagnosticInfo(referenceStep),
                            fractionFormAnalysis,
                            recommendations);
                }
                // 2. Затем проверяем ответ ученика
                if (studentStep.getState() == ParsedStep.State.PARSE_FAILED) {
                    yield mapStudentParseFailed(studentStep, fractionFormAnalysis, recommendations);
                }
                if (studentStep.getState() == ParsedStep.State.PARSED_NOT_EVALUABLE) {
                    yield mapStudentNotEvaluatable(studentStep, fractionFormAnalysis, recommendations);
                }
                // 3. Fallback (не должен срабатывать при корректной логике EquivalenceEngine)
                yield ExpressionValidationResult.nonEvaluatable(
                        ExpressionStudentErrorCode.NON_EVALUABLE,
                        "Expression not evaluable",
                        fractionFormAnalysis,
                        recommendations);
            }

            case BUDGET_EXHAUSTED -> {
                // Правило OQ-17: исчерпание бюджета — техническая невозможность, не ошибка ученика
                // Используем реальную диагностику из ParsedStep, а не жёстко заданную строку
                throw buildBudgetExhaustedException(referenceStep, studentStep);
            }

            case TECHNICAL_FAILURE -> {
                // Правило OQ-17: технический сбой — не ошибка ученика
                // Используем реальную диагностику из ParsedStep, а не жёстко заданную строку
                throw buildTechnicalFailureException(referenceStep, studentStep);
            }
        };
    }

    /**
     * Строит диагностическое сообщение для ошибки эталона, включая код ошибки вычисления (если есть).
     */
    private String buildReferenceDiagnosticInfo(ParsedStep referenceStep) {
        String baseInfo = "correctAnswer cannot be evaluated: " + referenceStep.getDiagnosticInfo();
        EvaluationErrorCode evalErrorCode = referenceStep.getEvaluationErrorCode();
        if (evalErrorCode != null) {
            return baseInfo + " (evaluationErrorCode=" + evalErrorCode.name() + ")";
        }
        VerificationInputErrorCode refErrorCode = referenceStep.getReferenceErrorCode();
        if (refErrorCode != null) {
            return baseInfo + " (referenceErrorCode=" + refErrorCode.name() + ")";
        }
        return baseInfo;
    }

    /**
     * Создаёт техническое исключение для исчерпания бюджета с реальной диагностикой из ParsedStep.
     * <p>
     * Логика определения источника бюджетной ошибки **идентична** {@link EquivalenceEngine#hasBudgetExhaustion(ParsedStep)}:
     * проверяются коды {@link EvaluationErrorCode#BUDGET_EXHAUSTED},
     * {@link EvaluationErrorCode#RESULT_BITS_EXCEEDED},
     * {@link EvaluationErrorCode#TEMP_BITS_EXCEEDED} в поле {@code evaluationErrorCode}
     * обоих шагов. Приоритет: эталон → ученик → бюджет сравнения.
     */
    private ExpressionTechnicalFailureException buildBudgetExhaustedException(
            ParsedStep referenceStep, ParsedStep studentStep) {

        // 1. Сначала проверяем эталон (приоритет по архитектуре и EquivalenceEngine)
        if (isBudgetExhaustion(referenceStep)) {
            String diagnostic = "Budget exhausted during reference answer normalization: "
                    + referenceStep.getEvaluationErrorCode().name()
                    + " — " + referenceStep.getDiagnosticInfo();
            return new ExpressionTechnicalFailureException(
                    "Expression check temporarily unavailable: computation budget exhausted (reference)",
                    diagnostic);
        }

        // 2. Затем проверяем ответ ученика
        if (isBudgetExhaustion(studentStep)) {
            String diagnostic = "Budget exhausted during student answer normalization: "
                    + studentStep.getEvaluationErrorCode().name()
                    + " — " + studentStep.getDiagnosticInfo();
            return new ExpressionTechnicalFailureException(
                    "Expression check temporarily unavailable: computation budget exhausted (student)",
                    diagnostic);
        }

        // 3. Fallback — исчерпание бюджета сравнения (ResourceGuard в EquivalenceEngine).
        //    Контракт EquivalenceEngine.check() не передаёт детали ResourceExhaustedException
        //    (message, required/remaining budget), возвращая только BUDGET_EXHAUSTED.
        //    Диагностика ограничена типизированной причиной: исчерпание выделенного бюджета сравнения.
        return new ExpressionTechnicalFailureException(
                "Expression check temporarily unavailable: computation budget exhausted (comparison)",
                "Budget exhausted during equivalence comparison: comparison ResourceGuard limit exceeded; "
                        + "original ResourceExhaustedException details not available via EquivalenceEngine contract");
    }

    /**
     * Создаёт техническое исключение для технического сбоя с реальной диагностикой из ParsedStep.
     * <p>
     * Соответствует логике {@link EquivalenceEngine}: проверка {@code State.TECHNICAL_FAILURE}
     * выполняется ПОСЛЕ проверки бюджетных кодов ошибок ({@link #isBudgetExhaustion(ParsedStep)}).
     * Поэтому сюда попадают только случаи, где {@code evaluationErrorCode != BUDGET_EXHAUSTED/RESULT_BITS_EXCEEDED/TEMP_BITS_EXCEEDED},
     * но {@code state == TECHNICAL_FAILURE}.
     */
    private ExpressionTechnicalFailureException buildTechnicalFailureException(
            ParsedStep referenceStep, ParsedStep studentStep) {

        // 1. Сначала проверяем эталон (приоритет)
        if (referenceStep.getState() == ParsedStep.State.TECHNICAL_FAILURE) {
            String diagnostic = "Technical failure during reference answer normalization: "
                    + (referenceStep.getEvaluationErrorCode() != null
                        ? referenceStep.getEvaluationErrorCode().name()
                        : "UNKNOWN")
                    + " — " + referenceStep.getDiagnosticInfo();
            return new ExpressionTechnicalFailureException(
                    "Expression check temporarily unavailable: technical failure (reference)",
                    diagnostic);
        }

        // 2. Затем проверяем ответ ученика
        if (studentStep.getState() == ParsedStep.State.TECHNICAL_FAILURE) {
            String diagnostic = "Technical failure during student answer normalization: "
                    + (studentStep.getEvaluationErrorCode() != null
                        ? studentStep.getEvaluationErrorCode().name()
                        : "UNKNOWN")
                    + " — " + studentStep.getDiagnosticInfo();
            return new ExpressionTechnicalFailureException(
                    "Expression check temporarily unavailable: technical failure (student)",
                    diagnostic);
        }

        // 3. Fallback — технический сбой в EquivalenceEngine (неожиданное исключение при сравнении).
        //    Контракт не предоставляет деталей исключения.
        return new ExpressionTechnicalFailureException(
                "Expression check temporarily unavailable: technical failure (comparison)",
                "Technical failure during equivalence comparison; original exception details not available via EquivalenceEngine contract");
    }

    /**
     * Проверяет, является ли ошибка шага бюджетным исчерпанием.
     * <p>
     * Логика **идентична** {@link EquivalenceEngine#hasBudgetExhaustion(ParsedStep)}:
     * проверяются коды {@link EvaluationErrorCode#BUDGET_EXHAUSTED},
     * {@link EvaluationErrorCode#RESULT_BITS_EXCEEDED},
     * {@link EvaluationErrorCode#TEMP_BITS_EXCEEDED}.
     */
    private boolean isBudgetExhaustion(ParsedStep step) {
        EvaluationErrorCode code = step.getEvaluationErrorCode();
        return code == EvaluationErrorCode.BUDGET_EXHAUSTED
                || code == EvaluationErrorCode.RESULT_BITS_EXCEEDED
                || code == EvaluationErrorCode.TEMP_BITS_EXCEEDED;
    }

    /**
     * Маппит состояние PARSE_FAILED студенческого шага в статус валидации.
     * Синтаксические ошибки → INVALID_SYNTAX.
     * UNSUPPORTED_OPERATION (переменные, степени) → NON_EVALUABLE.
     */
    private ExpressionValidationResult mapStudentParseFailed(
            ParsedStep studentStep,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        var studentErrorCode = studentStep.getStudentErrorCode();
        if (studentErrorCode == ExpressionStudentErrorCode.UNSUPPORTED_OPERATION) {
            return ExpressionValidationResult.nonEvaluatable(studentErrorCode, studentStep.getDiagnosticInfo(), fractionFormAnalysis, recommendations);
        }
        return ExpressionValidationResult.invalidSyntax(studentErrorCode, studentStep.getDiagnosticInfo(), fractionFormAnalysis, recommendations);
    }

    /**
     * Маппит состояние PARSED_NOT_EVALUABLE студенческого шага в код ошибки ученика.
     * <p>
     * Бюджетные коды ({@code BUDGET_EXHAUSTED}, {@code RESULT_BITS_EXCEEDED}, {@code TEMP_BITS_EXCEEDED})
     * классифицируются как технические сбои (OQ-17), а не как ошибки ученика.
     * Они не должны возвращать {@code NON_EVALUABLE} или {@code INVALID_SYNTAX}.
     */
    private ExpressionValidationResult mapStudentNotEvaluatable(
            ParsedStep studentStep,
            List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis,
            RecommendationResult recommendations) {
        var evalErrorCode = studentStep.getEvaluationErrorCode();
        var studentErrorCode = switch (evalErrorCode) {
            case DIVISION_BY_ZERO -> ExpressionStudentErrorCode.DIVISION_BY_ZERO;
            case UNSUPPORTED_OPERATION -> ExpressionStudentErrorCode.UNSUPPORTED_OPERATION;
            case EXPONENT_OUT_OF_RANGE -> ExpressionStudentErrorCode.EXPONENT_OUT_OF_RANGE;
            case ROOT_INDEX_OUT_OF_RANGE -> ExpressionStudentErrorCode.ROOT_INDEX_OUT_OF_RANGE;
            case ROOT_INDEX_NOT_INTEGER -> ExpressionStudentErrorCode.ROOT_INDEX_NOT_INTEGER;
            case EVEN_ROOT_OF_NEGATIVE -> ExpressionStudentErrorCode.EVEN_ROOT_OF_NEGATIVE;
            case EXACT_ROOT_NOT_EXISTS -> ExpressionStudentErrorCode.EXACT_ROOT_NOT_EXISTS;
            case ZERO_POWER_ZERO -> ExpressionStudentErrorCode.NON_EVALUABLE;
            case ZERO_NEGATIVE_POWER -> ExpressionStudentErrorCode.NON_EVALUABLE;
            // Бюджетные коды НЕ попадают сюда — они обрабатываются в isBudgetExhaustion → TECHNICAL_FAILURE
            case BUDGET_EXHAUSTED, RESULT_BITS_EXCEEDED, TEMP_BITS_EXCEEDED ->
                    throw new IllegalStateException("Budget exhaustion must be handled before this point");
            case EVALUATION_ERROR ->
                    ExpressionStudentErrorCode.NON_EVALUABLE;
            default -> ExpressionStudentErrorCode.NON_EVALUABLE; // консервативно
        };
        return ExpressionValidationResult.nonEvaluatable(studentErrorCode, studentStep.getDiagnosticInfo(), fractionFormAnalysis, recommendations);
    }
}
