package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.StepTransition;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionDiagnostic;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionDiagnosticCode;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionResult;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputErrorCode;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleMetadata;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;

import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты {@link TransitionValidator} и {@link StepTransition} — координатора проверки
 * педагогических переходов и фабрики шагов.
 *
 * <p>Покрывает классификации {@link TransitionResult}:
 * <ul>
 *   <li>{@link TransitionResult#VALID} — допустимые переходы с поддерживаемыми правилами и эквивалентными значениями (через {@link TransitionValidator})</li>
 *   <li>{@link TransitionResult#UNSUPPORTED} — неподдерживаемые/нераспознанные преобразования (через {@link TransitionMatcher} и реестр правил)</li>
 *   <li>{@link TransitionResult#NOT_EVALUABLE} — невычислимые шаги (PARSE_FAILED, PARSED_NOT_EVALUABLE) (через {@link TransitionValidator})</li>
 *   <li>{@link TransitionResult#TECHNICAL_FAILURE} — технические/бюджетные сбои (через {@link TransitionValidator})</li>
 * </ul>
 *
 * <p>Ветка {@link TransitionResult#INVALID} в текущей реализации недостижима через
 * {@link TransitionValidator#validate}: строговый структурный матч активных правил
 * гарантирует равенство вычисленных значений. Достижим только через явный фабричный
 * метод {@link StepTransition#invalid} — тестируется отдельно через
 * {@code validate_stepTransitionInvalidFactory_correctDiagnostic()}.
 * Для достижимости INVALID через валидатор потребуется отдельная математическая
 * семантика эквивалентности (поддержка переменных, уравнений, тождественности функций),
 * выходящая за пределы текущего контракта.
 *
 * <p>Проверяет:
 * <ul>
 *   <li>Строгую обработку граничных случаев с правильными диагностическими кодами</li>
 *   <li>TECHNICAL_FAILURE и BUDGET_EXHAUSTED не маскируются под другие результаты</li>
 *   <li>Порядок приоритетов классификации соблюдается</li>
 *   <li>Результат эквивалентности сохраняется раздельно от педагогической классификации</li>
 *   <li>Диагностика содержит правильный код, источник и контекст</li>
 *   <li>Коды ошибок обоих шагов сохраняются корректно</li>
 * </ul>
 */
class TransitionValidatorTest {

    private TransitionValidator validator;
    private TransitionMatcher matcher;
    private TransformationRuleRegistry ruleRegistry;
    private EquivalenceEngine equivalenceEngine;
    private StepNormalizer normalizer;

    @BeforeEach
    void setUp() {
        matcher = new TransitionMatcher(new TransformationRuleRegistry());
        ruleRegistry = new TransformationRuleRegistry();
        equivalenceEngine = new EquivalenceEngine();
        normalizer = new StepNormalizer();
        validator = new TransitionValidator(matcher, ruleRegistry, equivalenceEngine);
    }

    private ParsedStep parseStudent(String expr) {
        return normalizer.normalizeStudentStep(expr);
    }

    private StepTransition validate(String from, String to) {
        return validator.validate(parseStudent(from), parseStudent(to), new ResourceGuard());
    }

    // ==================== VALID (допустимые переходы) ====================

    @ParameterizedTest
    @MethodSource("validTransitions")
    void validate_returnsValid_forSupportedRulesWithEquivalentValues(String from, String to, TransitionRule expectedRule) {
        StepTransition result = validate(from, to);

        assertEquals(TransitionResult.VALID, result.getResult(),
                "Expected VALID for: " + from + " → " + to);
        assertTrue(result.getAppliedRule().isPresent());
        assertEquals(expectedRule, result.getAppliedRule().get());
        assertEquals(EquivalenceEngine.EquivalenceResult.EQUAL, result.getEquivalenceResult());

        // Check structured diagnostic
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TRANSITION_VALIDATOR, diagnostic.getSource());
        assertTrue(diagnostic.getRelatedRule().isPresent());
        assertEquals(expectedRule, diagnostic.getRelatedRule().get());
        assertTrue(diagnostic.getMessage().contains(expectedRule.getCode()));
        assertTrue(diagnostic.getMessage().contains("допустим"));
    }

    static Stream<Arguments> validTransitions() {
        return Stream.of(
                // DISTRIBUTIVE_EXPAND
                Arguments.of("2*(3+4)", "2*3+2*4", TransitionRule.DISTRIBUTIVE_EXPAND),
                Arguments.of("5*(2+3)", "5*2+5*3", TransitionRule.DISTRIBUTIVE_EXPAND),
                Arguments.of("2*(3-4)", "2*3-2*4", TransitionRule.DISTRIBUTIVE_EXPAND),
                Arguments.of("3*(4-1)", "3*4-3*1", TransitionRule.DISTRIBUTIVE_EXPAND),
                Arguments.of("2*3*(4+5)", "2*3*4+2*3*5", TransitionRule.DISTRIBUTIVE_EXPAND),
                Arguments.of("(3+4)*2", "3*2+4*2", TransitionRule.DISTRIBUTIVE_EXPAND),

                // DISTRIBUTIVE_FACTOR
                Arguments.of("2*3+2*4", "2*(3+4)", TransitionRule.DISTRIBUTIVE_FACTOR),
                Arguments.of("5*2+5*3", "5*(2+3)", TransitionRule.DISTRIBUTIVE_FACTOR),
                Arguments.of("2*3-2*4", "2*(3-4)", TransitionRule.DISTRIBUTIVE_FACTOR),
                Arguments.of("3*4-3*1", "3*(4-1)", TransitionRule.DISTRIBUTIVE_FACTOR),
                Arguments.of("2*3*4+2*3*5", "2*3*(4+5)", TransitionRule.DISTRIBUTIVE_FACTOR),
                Arguments.of("3*2+4*2", "(3+4)*2", TransitionRule.DISTRIBUTIVE_FACTOR),

                // REORDER_TERMS
                Arguments.of("2+3+4", "4+2+3", TransitionRule.REORDER_TERMS),
                Arguments.of("1+2+3+4", "4+3+2+1", TransitionRule.REORDER_TERMS),
                Arguments.of("10-3+2", "2+10-3", TransitionRule.REORDER_TERMS),
                Arguments.of("5-2+8-1", "8-1+5-2", TransitionRule.REORDER_TERMS),
                Arguments.of("(2+3)+4", "4+(2+3)", TransitionRule.REORDER_TERMS),
                Arguments.of("2*3*4", "4*2*3", TransitionRule.REORDER_TERMS),
                Arguments.of("2*3*4*5", "5*3*2*4", TransitionRule.REORDER_TERMS),
                Arguments.of("2*3", "3*2", TransitionRule.REORDER_TERMS),
                Arguments.of("2*(3*4)", "2*(4*3)", TransitionRule.REORDER_TERMS),
                Arguments.of("2*(3+4)", "2*(4+3)", TransitionRule.REORDER_TERMS),
                Arguments.of("10-(3-2)", "10-3+2", TransitionRule.REORDER_TERMS),
                Arguments.of("20-(5-3)", "20-5+3", TransitionRule.REORDER_TERMS),
                Arguments.of("100-(20-5)", "100-20+5", TransitionRule.REORDER_TERMS)
        );
    }

    // ==================== INVALID (математически некорректные переходы) ====================

    @Test
    void validate_stepTransitionInvalidFactory_correctDiagnostic() {
        // Этот тест проверяет фабричный метод StepTransition.invalid(), а НЕ TransitionValidator.validate().
        // Branching INVALID в TransitionValidator.validate() недостижим на текущем AST (L_v1),
        // так как строговый структурный матч активных правил гарантирует равенство вычисленных значений.
        // Для достижимости INVALID через TransitionValidator потребуется отдельная математическая
        // семантика эквивалентности (поддержка переменных, уравнений, тождественности функций),
        // которая выходит за пределы текущего контракта системы.
        
        ParsedStep fromStep = parseStudent("2*(3+4)");
        ParsedStep toStep = parseStudent("2*3+2*4");
        StepTransition result = StepTransition.invalid(fromStep, toStep, TransitionRule.DISTRIBUTIVE_EXPAND,
                EquivalenceEngine.EquivalenceResult.NOT_EQUAL);

        assertEquals(TransitionResult.INVALID, result.getResult());
        assertFalse(result.getAppliedRule().isPresent());

        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diagnostic.getSource());
        assertTrue(diagnostic.getRelatedRule().isPresent());
        assertEquals(TransitionRule.DISTRIBUTIVE_EXPAND, diagnostic.getRelatedRule().get());
        assertTrue(diagnostic.getMessage().contains("DISTRIBUTIVE_EXPAND"));
        assertTrue(diagnostic.getMessage().contains("не эквивалентны"));
    }

    @Test
    void validate_doesNotReachInvalid_whenCurrentAstAndRulesAreUsed() {
        // При текущем AST (только числа) и строгом структурном матче
        // ветка INVALID недостижима: если матчер нашёл правило, значения всегда равны.
        
        StepTransition result1 = validate("2*(3+4)", "2*3-2*4");
        assertEquals(TransitionResult.UNSUPPORTED, result1.getResult(),
                "Изменение знака делает структуру не соответствующей правилу");
        
        StepTransition result2 = validate("2*3+2*4", "2*(3-4)");
        assertEquals(TransitionResult.UNSUPPORTED, result2.getResult(),
                "Изменение знака в скобках делает структуру не соответствующей правилу");
        
        StepTransition result3 = validate("2+3+4", "2+3+5");
        assertEquals(TransitionResult.UNSUPPORTED, result3.getResult(),
                "Изменение слагаемого делает структуру не соответствующей правилу");
    }

    // ==================== UNSUPPORTED (неподдерживаемые/нераспознанные преобразования) ====================

    @ParameterizedTest
    @MethodSource("unsupportedTransitions")
    void validate_returnsUnsupported_forUnrecognizedOrLimitedRules(String from, String to) {
        StepTransition result = validate(from, to);

        assertEquals(TransitionResult.UNSUPPORTED, result.getResult(),
                "Expected UNSUPPORTED for: " + from + " → " + to);
        assertFalse(result.getAppliedRule().isPresent(),
                "UNSUPPORTED should not have applied rule");

        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertNotNull(diagnostic.getCode());
        assertTrue(TransitionDiagnosticCode.UNSUPPORTED_CODES.contains(diagnostic.getCode()));
        assertFalse(diagnostic.getMessage().isEmpty());
    }

    static Stream<Arguments> unsupportedTransitions() {
        return Stream.of(
                // Операции, не являющиеся ни одним правилом каталога
                Arguments.of("2+2", "2*2"),
                Arguments.of("2+3", "6"),
                Arguments.of("2^3", "8"),

                // Идентичные выражения (не переход)
                Arguments.of("2+3", "2+3"),
                Arguments.of("2*3", "2*3"),

                // Переходы, где матчер не находит правило (изменение значений/структуры)
                Arguments.of("2*(3+4)", "2*3-2*4"),
                Arguments.of("2*(3-4)", "2*3+2*4"),
                Arguments.of("2*3+2*4", "2*(3-4)"),
                Arguments.of("2*3-2*4", "2*(3+4)"),
                Arguments.of("2+3+4", "2+3+5"),
                Arguments.of("2*3*4", "2*3*5")
        );
    }

    @Test
    void validate_returnsUnsupported_forIdenticalExpressions_withCorrectDiagnostic() {
        StepTransition result = validate("2+3", "2+3");

        assertEquals(TransitionResult.UNSUPPORTED, result.getResult());
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TRANSITION_MATCHER, diagnostic.getSource());
        assertTrue(diagnostic.getMessage().contains("идентичны"));
    }

    // ==================== NOT_EVALUABLE (невычислимые шаги) ====================

    @ParameterizedTest
    @MethodSource("notEvaluatableTransitions")
    void validate_returnsNotEvaluatable_forNonEvaluatableSteps(String from, String to, String description) {
        ParsedStep fromStep = parseStudent(from);
        ParsedStep toStep = parseStudent(to);
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.NOT_EVALUABLE, result.getResult(),
                "Expected NOT_EVALUABLE for: " + description);
        assertFalse(result.getAppliedRule().isPresent(),
                "NOT_EVALUABLE should not have applied rule");

        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertTrue(diagnostic.getCode() == TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE
                || diagnostic.getCode() == TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE);
        assertFalse(diagnostic.getMessage().isEmpty());
        // Should have evaluation error code context
        assertTrue(diagnostic.getEvaluationErrorCode().isPresent() || diagnostic.getSource() == TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE);
    }

    static Stream<Arguments> notEvaluatableTransitions() {
        return Stream.of(
                // Деление на ноль -> PARSED_NOT_EVALUABLE
                Arguments.of("1/0", "2+3", "PARSED_NOT_EVALUABLE (div by zero) -> valid"),
                Arguments.of("2+3", "1/0", "valid -> PARSED_NOT_EVALUABLE (div by zero)")
        );
    }

    @Test
    void validate_returnsNotEvaluatable_forParseFailedSteps_withCorrectDiagnostic() {
        ParsedStep parseFailedStep = ParsedStep.studentParseFailed(
                "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                "Unexpected token at position 7");
        ParsedStep validStep = normalizer.normalizeStudentStep("2+3");

        // PARSE_FAILED в fromStep -> NOT_EVALUABLE
        StepTransition result1 = validator.validate(parseFailedStep, validStep, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result1.getResult());
        TransitionDiagnostic diag1 = result1.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag1.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag1.getSource());
        assertTrue(diag1.getStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, diag1.getStudentErrorCode().get());

        // PARSE_FAILED в toStep -> NOT_EVALUABLE
        StepTransition result2 = validator.validate(validStep, parseFailedStep, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result2.getResult());
        TransitionDiagnostic diag2 = result2.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag2.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TO_STEP, diag2.getSource());
        assertTrue(diag2.getStudentErrorCode().isPresent());
    }

    @Test
    void validate_returnsNotEvaluatable_forParseFailedBothSteps_withBothErrorCodes() {
        ParsedStep parseFailedFrom = ParsedStep.studentParseFailed(
                "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "Unexpected token");
        ParsedStep parseFailedTo = ParsedStep.studentParseFailed(
                "bad---", "bad---", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.MISSING_OPERAND, "Missing operand");

        StepTransition result = validator.validate(parseFailedFrom, parseFailedTo, new ResourceGuard());

        assertEquals(TransitionResult.NOT_EVALUABLE, result.getResult());
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diagnostic.getSource());
        // Should have both error codes
        assertTrue(diagnostic.getFromStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, diagnostic.getFromStudentErrorCode().get());
        assertTrue(diagnostic.getToStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.MISSING_OPERAND, diagnostic.getToStudentErrorCode().get());
    }

    @Test
    void validate_returnsNotEvaluatable_forReferenceParseFailedSteps_withCorrectDiagnostic() {
        ParsedStep referenceParseFailed = ParsedStep.referenceParseFailed(
                "bad", "bad", Lexer.Mode.L_V1,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.CORRECT_ANSWER,
                VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE,
                "Parse error");
        ParsedStep validStep = normalizer.normalizeStudentStep("2+3");

        StepTransition result1 = validator.validate(referenceParseFailed, validStep, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result1.getResult());
        TransitionDiagnostic diag1 = result1.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag1.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag1.getSource());
        assertTrue(diag1.getReferenceErrorCode().isPresent());
        assertEquals(VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE, diag1.getReferenceErrorCode().get());

        StepTransition result2 = validator.validate(validStep, referenceParseFailed, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result2.getResult());
        TransitionDiagnostic diag2 = result2.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag2.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TO_STEP, diag2.getSource());
    }

    @Test
    void validate_returnsNotEvaluatable_forParsedNotEvaluableSteps_withCorrectDiagnostic() {
        ParsedStep divByZeroFrom = parseStudent("1/0");
        ParsedStep validStep = normalizer.normalizeStudentStep("2+3");

        // PARSED_NOT_EVALUABLE в fromStep
        StepTransition result1 = validator.validate(divByZeroFrom, validStep, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result1.getResult());
        TransitionDiagnostic diag1 = result1.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag1.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag1.getSource());
        assertTrue(diag1.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag1.getEvaluationErrorCode().get());

        // PARSED_NOT_EVALUABLE в toStep
        StepTransition result2 = validator.validate(validStep, divByZeroFrom, new ResourceGuard());
        assertEquals(TransitionResult.NOT_EVALUABLE, result2.getResult());
        TransitionDiagnostic diag2 = result2.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag2.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TO_STEP, diag2.getSource());
    }

    @Test
    void validate_returnsNotEvaluatable_forParsedNotEvaluableBothSteps_withBothErrorCodes() {
        ParsedStep divByZeroFrom = parseStudent("1/0");
        ParsedStep divByZeroTo = parseStudent("2/0");

        StepTransition result = validator.validate(divByZeroFrom, divByZeroTo, new ResourceGuard());

        assertEquals(TransitionResult.NOT_EVALUABLE, result.getResult());
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diagnostic.getSource());
        // Should have both error codes
        assertTrue(diagnostic.getFromEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diagnostic.getFromEvaluationErrorCode().get());
        assertTrue(diagnostic.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diagnostic.getToEvaluationErrorCode().get());
    }

    // ==================== TECHNICAL_FAILURE (технические/бюджетные сбои) ====================

    @Test
    void validate_returnsTechnicalFailure_whenFromStepIsBudgetExhausted_withCorrectDiagnostic() {
        ParsedStep fromStep = ParsedStep.technicalFailure(
                "2+2", "2+2", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
                EvaluationErrorCode.BUDGET_EXHAUSTED,
                "Budget exhausted during evaluation");
        ParsedStep toStep = normalizer.normalizeStudentStep("2+2");

        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.TECHNICAL_FAILURE, result.getResult());
        assertFalse(result.getAppliedRule().isPresent());

        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diagnostic.getSource());
        assertTrue(diagnostic.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, diagnostic.getEvaluationErrorCode().get());
        assertTrue(diagnostic.getMessage().contains("BUDGET_EXHAUSTED"));
        assertTrue(diagnostic.getMessage().contains("предыдущий шаг"));
    }

    @Test
    void validate_returnsTechnicalFailure_whenToStepIsBudgetExhausted_withCorrectDiagnostic() {
        ParsedStep fromStep = normalizer.normalizeStudentStep("2+2");
        ParsedStep toStep = ParsedStep.technicalFailure(
                "2+2", "2+2", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
                EvaluationErrorCode.RESULT_BITS_EXCEEDED,
                "Result bits exceeded");

        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.TECHNICAL_FAILURE, result.getResult());
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TO_STEP, diagnostic.getSource());
        assertTrue(diagnostic.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.RESULT_BITS_EXCEEDED, diagnostic.getEvaluationErrorCode().get());
    }

    @Test
    void validate_returnsTechnicalFailure_whenBothStepsBudgetExhausted_withBothErrorCodes() {
        ParsedStep fromStep = ParsedStep.technicalFailure(
                "2+2", "2+2", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
                EvaluationErrorCode.BUDGET_EXHAUSTED, "Budget exhausted");
        ParsedStep toStep = ParsedStep.technicalFailure(
                "2+2", "2+2", Lexer.Mode.L_EXT,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
                EvaluationErrorCode.TEMP_BITS_EXCEEDED, "Temp bits exceeded");

        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.TECHNICAL_FAILURE, result.getResult());
        TransitionDiagnostic diagnostic = result.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED, diagnostic.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diagnostic.getSource());
        // Should have both error codes
        assertTrue(diagnostic.getFromEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, diagnostic.getFromEvaluationErrorCode().get());
        assertTrue(diagnostic.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.TEMP_BITS_EXCEEDED, diagnostic.getToEvaluationErrorCode().get());
    }



    // ==================== REDUCE_FRACTION — эквивалентность переходов (Этап 7, task 7.2) ====================

    @ParameterizedTest
    @MethodSource("reduceFractionEquivalenceCases")
    void validate_reduceFraction_equivalence(String from, String to) {
        ParsedStep fromStep = parseStudent(from);
        ParsedStep toStep = parseStudent(to);
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(EquivalenceEngine.EquivalenceResult.EQUAL, result.getEquivalenceResult(),
                "Equivalence should be EQUAL for: " + from + " → " + to);
    }

    static Stream<Arguments> reduceFractionEquivalenceCases() {
        return Stream.of(
                // Корректное сокращение: значения эквивалентны
                Arguments.of("6/18", "1/3"),
                Arguments.of("10/2", "5"),
                Arguments.of("-2/4", "-1/2"),
                Arguments.of("(6*10)/(4*5)", "3")
        );
    }

    @Test
    void validate_reduceFraction_incorrectGcd_equivalenceNotEqual() {
        // 6/18 → 2/3: значения НЕ эквивалентны (1/3 ≠ 2/3)
        ParsedStep fromStep = parseStudent("6/18");
        ParsedStep toStep = parseStudent("2/3");
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(EquivalenceEngine.EquivalenceResult.NOT_EQUAL, result.getEquivalenceResult(),
                "6/18 and 2/3 are not equivalent");
        assertEquals(TransitionResult.UNSUPPORTED, result.getResult(),
                "REDUCE_FRACTION is LIMITED, so validator returns UNSUPPORTED");
    }

    @Test
    void validate_reduceFraction_irreducible_noRule() {
        // 5/7 → 5/7: идентичное выражение, не переход
        ParsedStep fromStep = parseStudent("5/7");
        ParsedStep toStep = parseStudent("5/7");
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.UNSUPPORTED, result.getResult());
        assertFalse(result.getAppliedRule().isPresent());
    }

    @Test
    void validate_reduceFraction_zeroNumerator_noRule() {
        // 0/5 → 0: нормализация нуля, не REDUCE_FRACTION
        ParsedStep fromStep = parseStudent("0/5");
        ParsedStep toStep = parseStudent("0");
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.UNSUPPORTED, result.getResult(),
                "REDUCE_FRACTION is LIMITED status, validator returns UNSUPPORTED");
        assertFalse(result.getAppliedRule().isPresent());
    }

    @Test
    void validate_reduceFraction_integerConversion_noRule() {
        // 8/4 → 2: CONVERT_TO_INTEGER, не REDUCE_FRACTION
        ParsedStep fromStep = parseStudent("8/4");
        ParsedStep toStep = parseStudent("2");
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(TransitionResult.UNSUPPORTED, result.getResult(),
                "REDUCE_FRACTION is LIMITED status, validator returns UNSUPPORTED");
        assertFalse(result.getAppliedRule().isPresent());
    }

    @Test
    void validate_reduceFraction_signLoss_equivalenceNotEqual() {
        // −6/18 → 1/3: значения НЕ эквивалентны (−1/3 ≠ 1/3)
        ParsedStep fromStep = parseStudent("-6/18");
        ParsedStep toStep = parseStudent("1/3");
        StepTransition result = validator.validate(fromStep, toStep, new ResourceGuard());

        assertEquals(EquivalenceEngine.EquivalenceResult.NOT_EQUAL, result.getEquivalenceResult(),
                "−6/18 (−1/3) and 1/3 are not equivalent");
    }

    // ==================== REDUCE_FRACTION — классификация правила (Этап 7, task 7.3) ====================

    @Test
    void matcher_reduceFraction_isLimited_notActive() {
        TransformationRuleRegistry registry = new TransformationRuleRegistry();
        RuleMetadata meta = registry.getMetadata(TransitionRule.REDUCE_FRACTION);
        assertNotNull(meta);
        assertEquals(RuleSupportStatus.LIMITED, meta.getSupportStatus());
        assertFalse(meta.isActivelySupported());
        assertTrue(meta.isLimited());
    }

    @Test
    void matcher_doesNotReturnReduceFractionForAddFractions() {
        // 1/2 + 1/3 → 5/6: это ADD_FRACTIONS, не REDUCE_FRACTION
        TransitionMatcher.MatchResult result = matcher.match(parseStudent("1/2+1/3"), parseStudent("5/6"));
        assertFalse(result.isLimited() && result.getRule().map(r -> r == TransitionRule.REDUCE_FRACTION).orElse(false),
                "ADD_FRACTIONS transition should not be REDUCE_FRACTION");
    }

    @Test
    void matcher_doesNotReturnReduceFractionForMultiply() {
        // 2/3 * 3/4 → 6/12: это MULTIPLY, не REDUCE_FRACTION
        TransitionMatcher.MatchResult result = matcher.match(parseStudent("2/3*3/4"), parseStudent("6/12"));
        assertFalse(result.isLimited() && result.getRule().map(r -> r == TransitionRule.REDUCE_FRACTION).orElse(false),
                "MULTIPLY transition should not be REDUCE_FRACTION");
    }

    @Test
    void matcher_doesNotReturnReduceFractionForCommonDenominator() {
        // 1/2 + 1/3 → 3/6 + 2/6: это COMMON_DENOMINATOR, не REDUCE_FRACTION
        TransitionMatcher.MatchResult result = matcher.match(parseStudent("1/2+1/3"), parseStudent("3/6+2/6"));
        assertFalse(result.isLimited() && result.getRule().map(r -> r == TransitionRule.REDUCE_FRACTION).orElse(false),
                "COMMON_DENOMINATOR transition should not be REDUCE_FRACTION");
    }
}
