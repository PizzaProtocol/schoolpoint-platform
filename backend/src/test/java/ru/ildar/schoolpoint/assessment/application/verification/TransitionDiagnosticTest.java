package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.StepTransition;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionDiagnostic;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionDiagnosticCode;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionResult;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputErrorCode;
import ru.ildar.schoolpoint.assessment.application.verification.rule.RuleSupportStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты структурированной диагностики переходов ({@link TransitionDiagnostic}).
 *
 * <p>Проверяет:
 * <ul>
 *   <li>Правильность кодов диагностики для всех пяти категорий {@link TransitionResult}</li>
 *   <li>Правильность источника диагностики (fromStep, toStep, matcher, registry, engine, validator)</li>
 *   <li>Наличие контекста (relatedRule, evaluationErrorCode, studentErrorCode, referenceErrorCode)</li>
 *   <li>Связность кода диагностики с {@link TransitionResult}</li>
 *   <li>Сохранение кодов ошибок обоих шагов</li>
 * </ul>
 */
class TransitionDiagnosticTest {

    private static final ParsedStep VALID_FROM = createValidStep("2*(3+4)");
    private static final ParsedStep VALID_TO = createValidStep("2*3+2*4");
    private static final ParsedStep PARSE_FAILED_STEP = ParsedStep.studentParseFailed(
            "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
            ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "Unexpected token");
    private static final ParsedStep NOT_EVALUABLE_STEP = createNotEvaluableStep("1/0");
    private static final ParsedStep TECH_FAILURE_STEP = ParsedStep.technicalFailure(
            "2+2", "2+2", Lexer.Mode.L_EXT,
            ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.STUDENT_ANSWER,
            EvaluationErrorCode.BUDGET_EXHAUSTED, "Budget exhausted");

    private static ParsedStep createValidStep(String expr) {
        return new StepNormalizer().normalizeStudentStep(expr);
    }

    private static ParsedStep createNotEvaluableStep(String expr) {
        return new StepNormalizer().normalizeStudentStep(expr);
    }

    // ==================== VALID ====================

    @Test
    void diagnostic_valid_hasCorrectCodeAndSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.valid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND);

        assertEquals(TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TRANSITION_VALIDATOR, diag.getSource());
        assertTrue(diag.getRelatedRule().isPresent());
        assertEquals(TransitionRule.DISTRIBUTIVE_EXPAND, diag.getRelatedRule().get());
        assertTrue(diag.getMessage().contains("DISTRIBUTIVE_EXPAND"));
        assertTrue(diag.getMessage().contains("допустим"));
        assertEquals("2*(3+4)", diag.getFromStepExpression());
        assertEquals("2*3+2*4", diag.getToStepExpression());
    }

    @Test
    void diagnostic_valid_codeMapsToValidResult() {
        assertEquals(TransitionResult.VALID, TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT.getTransitionResult());
    }

    // ==================== INVALID ====================

    @Test
    void diagnostic_invalid_hasCorrectCodeAndSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.equivalenceNotEqual(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND);

        assertEquals(TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diag.getSource());
        assertTrue(diag.getRelatedRule().isPresent());
        assertEquals(TransitionRule.DISTRIBUTIVE_EXPAND, diag.getRelatedRule().get());
        assertTrue(diag.getMessage().contains("DISTRIBUTIVE_EXPAND"));
        assertTrue(diag.getMessage().contains("не эквивалентны"));
    }

    @Test
    void diagnostic_invalid_codeMapsToInvalidResult() {
        assertEquals(TransitionResult.INVALID, TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL.getTransitionResult());
    }

    // ==================== UNSUPPORTED ====================

    @ParameterizedTest
    @MethodSource("unsupportedDiagnostics")
    void diagnostic_unsupported_hasCorrectCodeAndSource(TransitionDiagnosticCode expectedCode,
                                                          TransitionDiagnostic.DiagnosticSource expectedSource,
                                                          TransitionDiagnostic diag) {
        assertEquals(expectedCode, diag.getCode());
        assertEquals(expectedSource, diag.getSource());
        assertEquals(TransitionResult.UNSUPPORTED, expectedCode.getTransitionResult());
    }

    static Stream<Arguments> unsupportedDiagnostics() {
        return Stream.of(
                Arguments.of(
                        TransitionDiagnosticCode.US_NO_MATCHING_RULE,
                        TransitionDiagnostic.DiagnosticSource.TRANSITION_MATCHER,
                        TransitionDiagnostic.noMatchingRule(VALID_FROM, VALID_TO)
                ),
                Arguments.of(
                        TransitionDiagnosticCode.US_RULE_LIMITED,
                        TransitionDiagnostic.DiagnosticSource.TRANSFORMATION_RULE_REGISTRY,
                        TransitionDiagnostic.ruleLimited(VALID_FROM, VALID_TO, TransitionRule.ADD_SUBTRACT_SAME_EXPRESSION, RuleSupportStatus.LIMITED)
                ),
                Arguments.of(
                        TransitionDiagnosticCode.US_RULE_RESERVED,
                        TransitionDiagnostic.DiagnosticSource.TRANSFORMATION_RULE_REGISTRY,
                        TransitionDiagnostic.ruleReserved(VALID_FROM, VALID_TO, TransitionRule.OTHER)
                ),
                Arguments.of(
                        TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS,
                        TransitionDiagnostic.DiagnosticSource.TRANSITION_MATCHER,
                        TransitionDiagnostic.identicalExpressions(VALID_FROM, VALID_TO)
                )
        );
    }

    @Test
    void diagnostic_unsupported_noMatchingRule_hasNoRelatedRule() {
        TransitionDiagnostic diag = TransitionDiagnostic.noMatchingRule(VALID_FROM, VALID_TO);
        assertFalse(diag.getRelatedRule().isPresent());
    }

    @Test
    void diagnostic_unsupported_ruleLimited_hasRelatedRule() {
        TransitionDiagnostic diag = TransitionDiagnostic.ruleLimited(VALID_FROM, VALID_TO, TransitionRule.POWER_ROOT, RuleSupportStatus.LIMITED);
        assertTrue(diag.getRelatedRule().isPresent());
        assertEquals(TransitionRule.POWER_ROOT, diag.getRelatedRule().get());
        assertTrue(diag.getMessage().contains("POWER_ROOT"));
        assertTrue(diag.getMessage().contains("LIMITED"));
    }

    @Test
    void diagnostic_unsupported_ruleReserved_hasRelatedRule() {
        TransitionDiagnostic diag = TransitionDiagnostic.ruleReserved(VALID_FROM, VALID_TO, TransitionRule.OTHER);
        assertTrue(diag.getRelatedRule().isPresent());
        assertEquals(TransitionRule.OTHER, diag.getRelatedRule().get());
        assertTrue(diag.getMessage().contains("OTHER"));
        assertTrue(diag.getMessage().contains("зарезервировано"));
    }

    @Test
    void diagnostic_unsupported_identicalExpressions_hasNoRelatedRule() {
        TransitionDiagnostic diag = TransitionDiagnostic.identicalExpressions(VALID_FROM, VALID_TO);
        assertFalse(diag.getRelatedRule().isPresent());
        assertTrue(diag.getMessage().contains("идентичны"));
    }

    // ==================== NOT_EVALUABLE ====================

    @Test
    void diagnostic_notEvaluatable_parseFailed_student_hasCorrectSourceAndErrorCode() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepParseFailed(
                PARSE_FAILED_STEP, VALID_TO,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                null,
                "test detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag.getSource());
        assertTrue(diag.getStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, diag.getStudentErrorCode().get());
        assertFalse(diag.getReferenceErrorCode().isPresent());
        assertTrue(diag.getMessage().contains("PARSE_FAILED"));
        assertTrue(diag.getMessage().contains("предыдущий шаг"));
        assertTrue(diag.getMessage().contains("UNEXPECTED_TOKEN"));
    }

    @Test
    void diagnostic_notEvaluatable_parseFailed_reference_hasCorrectSourceAndErrorCode() {
        ParsedStep refParseFailed = ParsedStep.referenceParseFailed(
                "bad", "bad", Lexer.Mode.L_V1,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.CORRECT_ANSWER,
                VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE, "Parse error");

        TransitionDiagnostic diag = TransitionDiagnostic.stepParseFailed(
                refParseFailed, VALID_TO,
                null,
                VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE,
                "test detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag.getSource());
        assertTrue(diag.getReferenceErrorCode().isPresent());
        assertEquals(VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE, diag.getReferenceErrorCode().get());
        assertFalse(diag.getStudentErrorCode().isPresent());
    }

    @Test
    void diagnostic_notEvaluatable_parseFailedBothSteps_hasBothErrorCodes() {
        ParsedStep fromStep = ParsedStep.studentParseFailed(
                "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "Unexpected token");
        ParsedStep toStep = ParsedStep.studentParseFailed(
                "bad---", "bad---", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.MISSING_OPERAND, "Missing operand");

        TransitionDiagnostic diag = TransitionDiagnostic.stepParseFailedBothSteps(
                fromStep, toStep,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                ExpressionStudentErrorCode.MISSING_OPERAND,
                null, null,
                "test detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, diag.getFromStudentErrorCode().get());
        assertTrue(diag.getToStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.MISSING_OPERAND, diag.getToStudentErrorCode().get());
    }

    @Test
    void diagnostic_notEvaluatable_parsedNotEvaluable_hasCorrectSourceAndErrorCode() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepParsedNotEvaluable(
                NOT_EVALUABLE_STEP, VALID_TO, EvaluationErrorCode.DIVISION_BY_ZERO, "detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag.getSource());
        assertTrue(diag.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag.getEvaluationErrorCode().get());
        assertTrue(diag.getMessage().contains("PARSED_NOT_EVALUABLE"));
        assertTrue(diag.getMessage().contains("DIVISION_BY_ZERO"));
    }

    @Test
    void diagnostic_notEvaluatable_parsedNotEvaluableBothSteps_hasBothErrorCodes() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepParsedNotEvaluableBothSteps(
                NOT_EVALUABLE_STEP, NOT_EVALUABLE_STEP,
                EvaluationErrorCode.DIVISION_BY_ZERO, EvaluationErrorCode.DIVISION_BY_ZERO, "detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag.getFromEvaluationErrorCode().get());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag.getToEvaluationErrorCode().get());
    }

    @Test
    void diagnostic_notEvaluatable_equivalence_hasCorrectSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.equivalenceNotEvaluable(VALID_FROM, VALID_TO, "detail");

        assertEquals(TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diag.getSource());
        assertFalse(diag.getRelatedRule().isPresent());
        assertTrue(diag.getMessage().contains("EquivalenceEngine"));
    }

    @Test
    void diagnostic_notEvaluatable_codeMapsToNotEvaluatableResult() {
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_STEP_PARSE_FAILED.getTransitionResult());
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE.getTransitionResult());
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE.getTransitionResult());
    }

    // ==================== TECHNICAL_FAILURE ====================

    @Test
    void diagnostic_technicalFailure_step_fromStep_hasCorrectSourceAndErrorCode() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepTechnicalFailure(
                TECH_FAILURE_STEP, VALID_TO, EvaluationErrorCode.BUDGET_EXHAUSTED, "detail");

        assertEquals(TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.FROM_STEP, diag.getSource());
        assertTrue(diag.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, diag.getEvaluationErrorCode().get());
        assertTrue(diag.getMessage().contains("TECHNICAL_FAILURE"));
        assertTrue(diag.getMessage().contains("предыдущий шаг"));
    }

    @Test
    void diagnostic_technicalFailure_step_toStep_hasCorrectSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepTechnicalFailure(
                VALID_FROM, TECH_FAILURE_STEP, EvaluationErrorCode.RESULT_BITS_EXCEEDED, "detail");

        assertEquals(TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TO_STEP, diag.getSource());
        assertTrue(diag.getEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.RESULT_BITS_EXCEEDED, diag.getEvaluationErrorCode().get());
        assertTrue(diag.getMessage().contains("следующий шаг"));
    }

    @Test
    void diagnostic_technicalFailure_step_bothSteps_hasCorrectSourceAndBothCodes() {
        TransitionDiagnostic diag = TransitionDiagnostic.stepTechnicalFailureBothSteps(
                TECH_FAILURE_STEP, TECH_FAILURE_STEP,
                EvaluationErrorCode.BUDGET_EXHAUSTED, EvaluationErrorCode.TEMP_BITS_EXCEEDED, "detail");

        assertEquals(TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, diag.getFromEvaluationErrorCode().get());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.TEMP_BITS_EXCEEDED, diag.getToEvaluationErrorCode().get());
    }

    @Test
    void diagnostic_technicalFailure_equivalenceEngine_hasCorrectSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.equivalenceTechnicalFailure(VALID_FROM, VALID_TO, "detail");

        assertEquals(TransitionDiagnosticCode.TF_EQUIVALENCE_TECHNICAL_FAILURE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diag.getSource());
        assertFalse(diag.getEvaluationErrorCode().isPresent());
        assertTrue(diag.getMessage().contains("EquivalenceEngine"));
    }

    @Test
    void diagnostic_technicalFailure_budgetExhausted_hasCorrectSource() {
        TransitionDiagnostic diag = TransitionDiagnostic.budgetExhausted(VALID_FROM, VALID_TO, "detail");

        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diag.getSource());
        assertTrue(diag.getMessage().contains("BUDGET_EXHAUSTED"));
    }

    @Test
    void diagnostic_technicalFailure_codeMapsToTechnicalFailureResult() {
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE.getTransitionResult());
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_EQUIVALENCE_TECHNICAL_FAILURE.getTransitionResult());
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED.getTransitionResult());
    }

    // ==================== CODE LOOKUP ====================

    @Test
    void diagnosticCode_fromCode_worksCaseInsensitive() {
        assertEquals(TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT,
                TransitionDiagnosticCode.fromCode("VAL_RULE_MATCHED_EQUIVALENT"));
        assertEquals(TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT,
                TransitionDiagnosticCode.fromCode("val_rule_matched_equivalent"));
        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED,
                TransitionDiagnosticCode.fromCode("tf_budget_exhausted"));
        assertNull(TransitionDiagnosticCode.fromCode("NON_EXISTENT_CODE"));
    }

    // ==================== STEP TRANSITION INTEGRATION ====================

    @Test
    void stepTransition_valid_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.valid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        assertEquals(TransitionResult.VALID, transition.getResult());
        assertEquals(TransitionRule.DISTRIBUTIVE_EXPAND, transition.getAppliedRule().get());
        assertEquals(ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL, transition.getEquivalenceResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.TRANSITION_VALIDATOR, diag.getSource());
    }

    @Test
    void stepTransition_invalid_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.invalid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EQUAL);

        assertEquals(TransitionResult.INVALID, transition.getResult());
        assertFalse(transition.getAppliedRule().isPresent());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.EQUIVALENCE_ENGINE, diag.getSource());
    }

    @Test
    void stepTransition_unsupported_noMatchingRule_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.unsupported(VALID_FROM, VALID_TO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        assertEquals(TransitionResult.UNSUPPORTED, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.US_NO_MATCHING_RULE, diag.getCode());
    }

    @Test
    void stepTransition_unsupported_identical_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.unsupportedIdentical(VALID_FROM, VALID_TO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        assertEquals(TransitionResult.UNSUPPORTED, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS, diag.getCode());
    }

    @Test
    void stepTransition_unsupported_reserved_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.unsupportedReserved(VALID_FROM, VALID_TO, TransitionRule.OTHER,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        assertEquals(TransitionResult.UNSUPPORTED, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.US_RULE_RESERVED, diag.getCode());
    }

    @Test
    void stepTransition_unsupported_limited_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.unsupportedLimited(VALID_FROM, VALID_TO, TransitionRule.POWER_ROOT,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        assertEquals(TransitionResult.UNSUPPORTED, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.US_RULE_LIMITED, diag.getCode());
    }

    @Test
    void stepTransition_notEvaluatable_parseFailed_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.notEvaluatableParseFailed(
                PARSE_FAILED_STEP, VALID_TO,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                null,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);

        assertEquals(TransitionResult.NOT_EVALUABLE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
    }

    @Test
    void stepTransition_notEvaluatable_parseFailedBothSteps_containsBothCodes() {
        ParsedStep fromStep = ParsedStep.studentParseFailed(
                "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "Unexpected token");
        ParsedStep toStep = ParsedStep.studentParseFailed(
                "bad---", "bad---", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.MISSING_OPERAND, "Missing operand");

        StepTransition transition = StepTransition.notEvaluatableParseFailedBothSteps(
                fromStep, toStep,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                ExpressionStudentErrorCode.MISSING_OPERAND,
                null, null,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);

        assertEquals(TransitionResult.NOT_EVALUABLE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromStudentErrorCode().isPresent());
        assertTrue(diag.getToStudentErrorCode().isPresent());
    }

    @Test
    void stepTransition_notEvaluatable_parsedNotEvaluable_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.notEvaluatableParsedNotEvaluable(
                NOT_EVALUABLE_STEP, VALID_TO,
                EvaluationErrorCode.DIVISION_BY_ZERO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);

        assertEquals(TransitionResult.NOT_EVALUABLE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag.getCode());
    }

    @Test
    void stepTransition_notEvaluatable_parsedNotEvaluableBothSteps_containsBothCodes() {
        StepTransition transition = StepTransition.notEvaluatableParsedNotEvaluableBothSteps(
                NOT_EVALUABLE_STEP, NOT_EVALUABLE_STEP,
                EvaluationErrorCode.DIVISION_BY_ZERO, EvaluationErrorCode.DIVISION_BY_ZERO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);

        assertEquals(TransitionResult.NOT_EVALUABLE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromEvaluationErrorCode().isPresent());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
    }

    @Test
    void stepTransition_notEvaluatable_equivalence_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.notEvaluatableEquivalence(
                VALID_FROM, VALID_TO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EVALUABLE);

        assertEquals(TransitionResult.NOT_EVALUABLE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE, diag.getCode());
    }

    @Test
    void stepTransition_technicalFailure_step_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.technicalFailureStep(
                TECH_FAILURE_STEP, VALID_TO,
                EvaluationErrorCode.BUDGET_EXHAUSTED,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE);

        assertEquals(TransitionResult.TECHNICAL_FAILURE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE, diag.getCode());
    }

    @Test
    void stepTransition_technicalFailure_bothSteps_containsBothCodes() {
        StepTransition transition = StepTransition.technicalFailureBothSteps(
                TECH_FAILURE_STEP, TECH_FAILURE_STEP,
                EvaluationErrorCode.BUDGET_EXHAUSTED, EvaluationErrorCode.TEMP_BITS_EXCEEDED,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE);

        assertEquals(TransitionResult.TECHNICAL_FAILURE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromEvaluationErrorCode().isPresent());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
    }

    @Test
    void stepTransition_technicalFailure_equivalence_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.technicalFailureEquivalence(
                VALID_FROM, VALID_TO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.TECHNICAL_FAILURE);

        assertEquals(TransitionResult.TECHNICAL_FAILURE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_EQUIVALENCE_TECHNICAL_FAILURE, diag.getCode());
    }

    @Test
    void stepTransition_technicalFailure_budgetExhausted_containsStructuredDiagnostic() {
        StepTransition transition = StepTransition.technicalFailureBudgetExhausted(
                VALID_FROM, VALID_TO,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.BUDGET_EXHAUSTED);

        assertEquals(TransitionResult.TECHNICAL_FAILURE, transition.getResult());

        TransitionDiagnostic diag = transition.getDiagnostic();
        assertEquals(TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED, diag.getCode());
    }

    @Test
    void stepTransition_getDiagnosticInfo_deprecated_returnsMessage() {
        StepTransition transition = StepTransition.valid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND,
                ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL);

        String deprecatedInfo = transition.getDiagnosticInfo();
        assertEquals(transition.getDiagnostic().getMessage(), deprecatedInfo);
        assertFalse(deprecatedInfo.isEmpty());
    }

    @Test
    void stepTransition_valid_throwsOnWrongEquivalenceResult() {
        assertThrows(IllegalArgumentException.class, () ->
                StepTransition.valid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND,
                        ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.NOT_EQUAL));
    }

    @Test
    void stepTransition_invalid_throwsOnWrongEquivalenceResult() {
        assertThrows(IllegalArgumentException.class, () ->
                StepTransition.invalid(VALID_FROM, VALID_TO, TransitionRule.DISTRIBUTIVE_EXPAND,
                        ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine.EquivalenceResult.EQUAL));
    }

    @Test
    void diagnostic_notEvaluatable_mixedParseFailedAndNotEvaluable_hasBothErrorCodes() {
        ParsedStep fromStep = ParsedStep.studentParseFailed(
                "invalid+++", "invalid+++", Lexer.Mode.L_EXT,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN, "Unexpected token");
        ParsedStep toStep = createNotEvaluableStep("1/0");

        TransitionDiagnostic diag = TransitionDiagnostic.stepParseFailedAndNotEvaluable(
                fromStep, toStep,
                ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                null,
                null,
                null,
                null,
                EvaluationErrorCode.DIVISION_BY_ZERO,
                "test detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromStudentErrorCode().isPresent());
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, diag.getFromStudentErrorCode().get());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag.getToEvaluationErrorCode().get());
    }


    @Test
    void diagnostic_notEvaluatable_mixedWithReferenceErrors_hasBothErrorCodes() {
        ParsedStep fromStep = ParsedStep.referenceParseFailed(
                "bad", "bad", Lexer.Mode.L_V1,
                ru.ildar.schoolpoint.assessment.application.verification.model.VerificationInputRole.CORRECT_ANSWER,
                VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE, "Parse error");
        ParsedStep toStep = createNotEvaluableStep("1/0");

        TransitionDiagnostic diag = TransitionDiagnostic.stepParseFailedAndNotEvaluable(
                fromStep, toStep,
                null,
                VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE,
                null,
                null,
                null,
                EvaluationErrorCode.DIVISION_BY_ZERO,
                "test detail");

        assertEquals(TransitionDiagnosticCode.NE_STEP_PARSE_FAILED, diag.getCode());
        assertEquals(TransitionDiagnostic.DiagnosticSource.BOTH_STEPS, diag.getSource());
        assertTrue(diag.getFromReferenceErrorCode().isPresent());
        assertEquals(VerificationInputErrorCode.REFERENCE_NOT_EVALUABLE, diag.getFromReferenceErrorCode().get());
        assertTrue(diag.getToEvaluationErrorCode().isPresent());
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, diag.getToEvaluationErrorCode().get());
    }

}
