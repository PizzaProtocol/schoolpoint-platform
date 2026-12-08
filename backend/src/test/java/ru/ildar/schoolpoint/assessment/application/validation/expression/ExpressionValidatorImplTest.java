package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine;
import ru.ildar.schoolpoint.assessment.application.verification.StepNormalizer;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты {@link ExpressionValidatorImpl} — полного цикла проверки математического ответа.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Полный пайплайн: контракт → нормализация (StepNormalizer) → сравнение (EquivalenceEngine)</li>
 *   <li>Результат {@code VERIFIED} для математически эквивалентных ответов</li>
 *   <li>Результат {@code NOT_VERIFIED} для неэквивалентных ответов</li>
 *   <li>Классификацию синтаксических ошибок ученика как {@code INVALID_SYNTAX}</li>
 *   <li>Классификацию вычислительно неподдерживаемых выражений как {@code NON_EVALUABLE}</li>
 *   <li>Классификацию ошибок эталона как {@code INVALID_CONTRACT}</li>
 *   <li>Обработку {@code UNSUPPORTED_OPERATION} → {@code NON_EVALUABLE}</li>
 *   <li>Обработку деления на ноль → {@code NON_EVALUABLE}</li>
 *   <li>Точное сравнение через valueEquals (перекрёстное умножение)</li>
 * </ul>
 */
class ExpressionValidatorImplTest {

    private final ExpressionValidator validator = new ExpressionValidatorImpl(
            new InputContractValidator(),
            new StepNormalizer(),
            new EquivalenceEngine()
    );

    // ==================== VERIFIED ====================
    // correctAnswer must be canonical (reduced) or legacy form; studentAnswer can be expression

    @ParameterizedTest
    @MethodSource("verifiedCases")
    void validate_equivalentAnswers_verified(String correct, String student) {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(correct, student));

        assertEquals(ExpressionValidationStatus.VERIFIED, result.status(),
                "Expected VERIFIED for correct=" + correct + ", student=" + student);
        assertNull(result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertTrue(result.isVerified());
    }

    static Stream<Arguments> verifiedCases() {
        return Stream.of(
                // Простые целые
                Arguments.of("42", "42"),
                Arguments.of("0", "0"),
                Arguments.of("-7", "-7"),
                
                // Дробные эквивалентности (valueEquals)
                Arguments.of("1/2", "2/4"),
                Arguments.of("3/4", "6/8"),
                Arguments.of("-1/2", "-2/4"),
                Arguments.of("2/3", "4/6"),
                
                // Десятичные и дроби (correct is legacy form)
                Arguments.of("1.5", "3/2"),
                Arguments.of("-0.5", "-1/2"),
                
                // Вычисления, дающие тот же результат (correct is canonical)
                Arguments.of("5/6", "1/2 + 1/3"),
                Arguments.of("6", "2 * 3"),
                Arguments.of("3/8", "1/2 × 3/4"),
                Arguments.of("2/3", "(1/2) ÷ (3/4)"),
                
                // Legacy формы эталона
                Arguments.of("15/10", "3/2"),
                Arguments.of("20/2", "10"),
                Arguments.of("1.5", "3/2"),
                Arguments.of("-0.5", "-1/2"),
                Arguments.of("5/1", "5"),
                Arguments.of("0/5", "0"),
                
                // S1 regroup примеры (correct is canonical result of S1)
                // 1/2/3/4 matches S1 pattern ((a/b)/c)/d → (a*d)/(b*c) = (1*4)/(2*3) = 2/3
                Arguments.of("2/3", "1/2/3/4"),
                Arguments.of("2/3", "(1/2) ÷ (3/4)"),
                Arguments.of("1/24", "1/(2×3)/4"),
                Arguments.of("24/5", "2×3×4/5"),
                Arguments.of("1/2", "2/3 × 3/4"),    // 6/12 = 1/2
                Arguments.of("3/8", "1/2 × 3/4"),
                Arguments.of("3/8", "1/2 × 3 ÷ 4"),
                Arguments.of("2/3", "1/2 ÷ 3 × 4"),  // ((1/2)/3)*4 = 2/3
                Arguments.of("3/2", "2 × 3 ÷ 4"),    // 6/4 = 3/2
                Arguments.of("3/8", "(1/2) × 3 ÷ 4"),
                Arguments.of("2/15", "((1/2)/3) × 4 ÷ 5")
        );
    }

    // ==================== NOT_VERIFIED ====================

    @ParameterizedTest
    @MethodSource("notVerifiedCases")
    void validate_nonEquivalentAnswers_notVerified(String correct, String student) {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(correct, student));

        assertEquals(ExpressionValidationStatus.NOT_VERIFIED, result.status(),
                "Expected NOT_VERIFIED for correct=" + correct + ", student=" + student);
        assertNull(result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertFalse(result.isVerified());
    }

    static Stream<Arguments> notVerifiedCases() {
        return Stream.of(
                Arguments.of("1/2", "1/3"),
                Arguments.of("3/4", "2/3"),
                Arguments.of("2", "3"),
                Arguments.of("1/2", "2/5"),
                Arguments.of("3/2", "1.6"),  // 3/2 != 1.6
                Arguments.of("1/2", "3/4")   // mathematically different
        );
    }

    // ==================== INVALID_CONTRACT (эталон) ====================

    @Test
    void validate_missingCorrectAnswer_invalidContract() {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(null, "1/2"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_blankCorrectAnswer_invalidContract() {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("", "1/2"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_correctAnswerTooLong_invalidContract() {
        String longAnswer = "1".repeat(501);
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(longAnswer, "1/2"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG, result.contractErrorCode());
    }

    @ParameterizedTest
    @MethodSource("invalidCorrectAnswerCases")
    void validate_invalidCorrectAnswerFormat_invalidContract(String invalidCorrect) {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(invalidCorrect, "1/2"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, result.contractErrorCode());
    }

    static Stream<Arguments> invalidCorrectAnswerCases() {
        return Stream.of(
                Arguments.of("1/2 + 3"),
                Arguments.of("x"),
                Arguments.of("1^2"),
                Arguments.of("1/0"),
                Arguments.of("3.14"),
                Arguments.of("-1.5")
        );
    }

    @Test
    void validate_correctAnswerExpressionNotEvaluable_invalidContract() {
        // Эталон "1/0" проходит контракт (legacy не проверяет вычислимость), но падает при вычислении
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("1/0", "1/2"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, result.contractErrorCode());
    }

    // ==================== INVALID_SYNTAX (ученик) ====================

    @Test
    void validate_blankStudentAnswer_invalidSyntax() {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("3/2", ""));

        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.EMPTY_ANSWER, result.studentErrorCode());
    }

    @Test
    void validate_studentAnswerTooLong_invalidSyntax() {
        String longAnswer = "1".repeat(1001);
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("3/2", longAnswer));

        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.EXPRESSION_TOO_LONG, result.studentErrorCode());
    }

    @ParameterizedTest
    @MethodSource("syntaxErrorCases")
    void validate_syntaxError_invalidSyntax(String studentAnswer, ExpressionStudentErrorCode expectedCode) {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("3/2", studentAnswer));

        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status(),
                "Expected INVALID_SYNTAX for: " + studentAnswer);
        assertEquals(expectedCode, result.studentErrorCode(),
                "Wrong error code for: " + studentAnswer);
    }

    static Stream<Arguments> syntaxErrorCases() {
        return Stream.of(
                Arguments.of("1 +", ExpressionStudentErrorCode.UNEXPECTED_TOKEN),
                Arguments.of("2 *", ExpressionStudentErrorCode.UNEXPECTED_TOKEN),
                Arguments.of("(1 + 2", ExpressionStudentErrorCode.MISSING_PARENTHESIS),
                Arguments.of("1 + 2)", ExpressionStudentErrorCode.UNEXPECTED_TOKEN),
                Arguments.of("1 + * 2", ExpressionStudentErrorCode.UNEXPECTED_TOKEN)
        );
    }

    // ==================== NON_EVALUABLE ====================

    @ParameterizedTest
    @MethodSource("nonEvaluatableCases")
    void validate_nonEvaluatable_nonEvaluatable(String studentAnswer, ExpressionStudentErrorCode expectedCode) {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("3/2", studentAnswer));

        assertEquals(ExpressionValidationStatus.NON_EVALUABLE, result.status(),
                "Expected NON_EVALUABLE for: " + studentAnswer);
        assertEquals(expectedCode, result.studentErrorCode(),
                "Wrong error code for: " + studentAnswer);
    }

    static Stream<Arguments> nonEvaluatableCases() {
        return Stream.of(
                Arguments.of("1/0", ExpressionStudentErrorCode.DIVISION_BY_ZERO),
                Arguments.of("1 ÷ 0", ExpressionStudentErrorCode.DIVISION_BY_ZERO),
                Arguments.of("1/2/0", ExpressionStudentErrorCode.DIVISION_BY_ZERO),
                Arguments.of("x", ExpressionStudentErrorCode.UNSUPPORTED_OPERATION),
                Arguments.of("x + 1", ExpressionStudentErrorCode.UNSUPPORTED_OPERATION),
                Arguments.of("0^0", ExpressionStudentErrorCode.NON_EVALUABLE),
                Arguments.of("0^-1", ExpressionStudentErrorCode.NON_EVALUABLE)
        );
    }

    // ==================== Приоритет ошибок ====================

    @Test
    void validate_contractErrorBeforeSyntaxError() {
        // correctAnswer too long, studentAnswer has syntax error
        // Contract error takes priority
        String longCorrect = "1".repeat(501);
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest(longCorrect, "1 +"));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG, result.contractErrorCode());
    }

    @Test
    void validate_studentAnswerMissing_invalidContract() {
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("3/2", null));

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_STUDENT_ANSWER, result.contractErrorCode());
    }

    // ==================== RECOMMENDATIONS (Этап 4) ====================

    @Test
    void validate_correctNonReduced_sideChannelContainsBoth() {
        // correctAnswer = "6/5", studentAnswer = "12/10" → VERIFIED + BOTH recommendation
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("6/5", "12/10"));

        assertEquals(ExpressionValidationStatus.VERIFIED, result.status());
        assertTrue(result.isVerified());
        
        // Check side-channel recommendations
        var recommendations = result.getRecommendations();
        assertNotNull(recommendations);
        assertTrue(recommendations.hasRecommendations());
        assertEquals(1, recommendations.recommendations().size());
        
        var rec = recommendations.recommendations().get(0);
        assertEquals(ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationType.BOTH, rec.type());
        assertEquals(ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationTexts.BOTH, rec.text());
        assertEquals(ru.ildar.schoolpoint.math.fraction.recommendation.Severity.WARNING, rec.severity());
    }

    @Test
    void validate_correctReducedProper_sideChannelEmpty() {
        // correctAnswer = "1/2", studentAnswer = "1/2" → VERIFIED + no recommendations
        // 1/2 is proper, not reducible, not improper → no recommendations
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("1/2", "1/2"));

        assertEquals(ExpressionValidationStatus.VERIFIED, result.status());
        assertTrue(result.isVerified());
        
        // Check side-channel recommendations - should be empty
        var recommendations = result.getRecommendations();
        assertNotNull(recommendations);
        assertFalse(recommendations.hasRecommendations());
    }

    @Test
    void validate_incorrect_sideChannelContainsBoth() {
        // correctAnswer = "1/2", studentAnswer = "12/10" → NOT_VERIFIED + BOTH recommendation
        // Form analyzed independently of correctness
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("1/2", "12/10"));

        assertEquals(ExpressionValidationStatus.NOT_VERIFIED, result.status());
        assertFalse(result.isVerified());
        
        // Check side-channel recommendations - should still contain BOTH
        var recommendations = result.getRecommendations();
        assertNotNull(recommendations);
        assertTrue(recommendations.hasRecommendations());
        assertEquals(1, recommendations.recommendations().size());
        
        var rec = recommendations.recommendations().get(0);
        assertEquals(ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationType.BOTH, rec.type());
    }

    @Test
    void validate_technicalStatuses_notInRecommendations() {
        // NOT_EVALUABLE / BUDGET_EXHAUSTED in side-channel → recommendations empty
        // (technical statuses are not pedagogical recommendations)
        
        // Division by zero → NON_EVALUABLE
        ExpressionValidationResult result1 = validator.validate(
                new ExpressionValidationRequest("3/2", "1/0"));
        
        assertEquals(ExpressionValidationStatus.NON_EVALUABLE, result1.status());
        var recommendations1 = result1.getRecommendations();
        assertNotNull(recommendations1);
        // Technical error should not produce pedagogical recommendations
        assertFalse(recommendations1.hasRecommendations(), 
            "Division by zero should not produce recommendations");
        
        // Compound fraction with budget exhausted - hard to trigger in unit test
        // but we verify the engine filters technical statuses
        // This is covered by RecommendationEngineTest.compound_budgetExhausted_noPedagogicalRecommendation
    }

    @Test
    void validate_notAnalyzed_notInRecommendations() {
        // NotAnalyzedFractionResult → recommendations empty
        // This happens when AST has nodes that Analyzer doesn't understand
        // Simple case: integer answer has no fractions to analyze
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("42", "42"));
        
        assertEquals(ExpressionValidationStatus.VERIFIED, result.status());
        var recommendations = result.getRecommendations();
        assertNotNull(recommendations);
        // Integer has no fractions → no analysis → no recommendations
        assertFalse(recommendations.hasRecommendations());
    }
}
