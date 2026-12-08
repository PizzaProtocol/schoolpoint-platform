package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationResult;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты контракта Backend Math Validator для EXPRESSION.
 *
 * <p>Проверяют корректность типизированных моделей запроса и результата,
 * соответствие статусов спецификации и разделение ошибок эталона/ученика.
 */
class ExpressionValidationContractTest {

    @Test
    void validationStatus_hasAllFiveRequiredStatuses() {
        ExpressionValidationStatus[] values = ExpressionValidationStatus.values();

        assertEquals(6, values.length);
        assertTrue(contains(values, ExpressionValidationStatus.VERIFIED));
        assertTrue(contains(values, ExpressionValidationStatus.NOT_VERIFIED));
        assertTrue(contains(values, ExpressionValidationStatus.INVALID_CONTRACT));
        assertTrue(contains(values, ExpressionValidationStatus.INVALID_SYNTAX));
        assertTrue(contains(values, ExpressionValidationStatus.NON_EVALUABLE));
        assertTrue(contains(values, ExpressionValidationStatus.TECHNICAL_FAILURE));
    }

    @Test
    void validationRequest_acceptsNullCorrectAnswer() {
        // Record allows null values - validation happens in InputContractValidator
        ExpressionValidationRequest request = new ExpressionValidationRequest(null, "1/2");
        assertNull(request.correctAnswer());
    }

    @Test
    void validationRequest_acceptsBlankCorrectAnswer() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("", "1/2");
        assertEquals("", request.correctAnswer());
        
        request = new ExpressionValidationRequest("   ", "1/2");
        assertEquals("   ", request.correctAnswer());
    }

    @Test
    void validationRequest_acceptsTooLongCorrectAnswer() {
        // Record allows any length - validation happens in InputContractValidator
        String longAnswer = "1".repeat(501);
        ExpressionValidationRequest request = new ExpressionValidationRequest(longAnswer, "1/2");
        assertEquals(longAnswer, request.correctAnswer());
    }

    @Test
    void validationRequest_acceptsNullStudentAnswer() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", null);
        assertTrue(request.isStudentAnswerMissing());
        assertFalse(request.isStudentAnswerEmpty());
    }

    @Test
    void validationRequest_acceptsBlankStudentAnswer() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", "   ");
        assertFalse(request.isStudentAnswerMissing());
        assertTrue(request.isStudentAnswerEmpty());
    }

    @Test
    void validationRequest_acceptsNonEmptyStudentAnswer() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", "1/2");
        assertFalse(request.isStudentAnswerMissing());
        assertFalse(request.isStudentAnswerEmpty());
    }

    @Test
    void validationResult_verified_hasNoErrorCodes() {
        ExpressionValidationResult result = ExpressionValidationResult.verified();

        assertEquals(ExpressionValidationStatus.VERIFIED, result.status());
        assertNull(result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertTrue(result.isVerified());
        assertFalse(result.isContractError());
        assertFalse(result.isStudentError());
        // fractionFormAnalysis should be empty list
        assertTrue(result.getFractionFormAnalysis().isEmpty());
        // recommendations should be empty
        assertFalse(result.getRecommendations().hasRecommendations());
    }

    @Test
    void validationResult_notVerified_hasNoErrorCodes() {
        ExpressionValidationResult result = ExpressionValidationResult.notVerified();

        assertEquals(ExpressionValidationStatus.NOT_VERIFIED, result.status());
        assertNull(result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertFalse(result.isVerified());
        assertFalse(result.isContractError());
        assertFalse(result.isStudentError());
        assertTrue(result.getFractionFormAnalysis().isEmpty());
        assertFalse(result.getRecommendations().hasRecommendations());
    }

    @Test
    void validationResult_invalidContract_requiresContractErrorCode() {
        ExpressionValidationResult result = ExpressionValidationResult.invalidContract(
                ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, "diagnostic");

        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, result.contractErrorCode());
        assertNull(result.studentErrorCode());
        assertTrue(result.isContractError());
        assertFalse(result.isStudentError());
        assertTrue(result.getFractionFormAnalysis().isEmpty());
        assertFalse(result.getRecommendations().hasRecommendations());
    }

    @Test
    void validationResult_invalidSyntax_requiresStudentErrorCode() {
        ExpressionValidationResult result = ExpressionValidationResult.invalidSyntax(
                ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, "diagnostic");

        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertFalse(result.isContractError());
        assertTrue(result.isStudentError());
        assertTrue(result.getFractionFormAnalysis().isEmpty());
        assertFalse(result.getRecommendations().hasRecommendations());
    }

    @Test
    void validationResult_nonEvaluatable_requiresStudentErrorCode() {
        ExpressionValidationResult result = ExpressionValidationResult.nonEvaluatable(
                ExpressionStudentErrorCode.DIVISION_BY_ZERO, "diagnostic");

        assertEquals(ExpressionValidationStatus.NON_EVALUABLE, result.status());
        assertEquals(ExpressionStudentErrorCode.DIVISION_BY_ZERO, result.studentErrorCode());
        assertNull(result.contractErrorCode());
        assertFalse(result.isContractError());
        assertTrue(result.isStudentError());
        assertTrue(result.getFractionFormAnalysis().isEmpty());
        assertFalse(result.getRecommendations().hasRecommendations());
    }

    @Test
    void validationResult_rejectsMismatchedStatusAndErrorCodes() {
        // VERIFIED with studentErrorCode
        assertThrows(IllegalArgumentException.class,
                () -> new ExpressionValidationResult(
                        ExpressionValidationStatus.VERIFIED,
                        ExpressionStudentErrorCode.EMPTY_ANSWER,
                        null,
                        null,
                        List.of(),
                        RecommendationResult.empty()));

        // INVALID_CONTRACT with studentErrorCode
        assertThrows(IllegalArgumentException.class,
                () -> new ExpressionValidationResult(
                        ExpressionValidationStatus.INVALID_CONTRACT,
                        ExpressionStudentErrorCode.EMPTY_ANSWER,
                        ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                        null,
                        List.of(),
                        RecommendationResult.empty()));

        // INVALID_SYNTAX without studentErrorCode
        assertThrows(IllegalArgumentException.class,
                () -> new ExpressionValidationResult(
                        ExpressionValidationStatus.INVALID_SYNTAX,
                        null,
                        null,
                        null,
                        List.of(),
                        RecommendationResult.empty()));

        // INVALID_SYNTAX with contractErrorCode
        assertThrows(IllegalArgumentException.class,
                () -> new ExpressionValidationResult(
                        ExpressionValidationStatus.INVALID_SYNTAX,
                        ExpressionStudentErrorCode.EMPTY_ANSWER,
                        ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                        null,
                        List.of(),
                        RecommendationResult.empty()));
    }

    @Test
    void studentErrorCode_hasAllRequiredCodes() {
        ExpressionStudentErrorCode[] values = ExpressionStudentErrorCode.values();

        assertTrue(contains(values, ExpressionStudentErrorCode.EMPTY_ANSWER));
        assertTrue(contains(values, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION));
        assertTrue(contains(values, ExpressionStudentErrorCode.INVALID_FRACTION));
        assertTrue(contains(values, ExpressionStudentErrorCode.UNEXPECTED_TOKEN));
        assertTrue(contains(values, ExpressionStudentErrorCode.MISSING_PARENTHESIS));
        assertTrue(contains(values, ExpressionStudentErrorCode.MISSING_OPERAND));
        assertTrue(contains(values, ExpressionStudentErrorCode.DIVISION_BY_ZERO));
        assertTrue(contains(values, ExpressionStudentErrorCode.EXPRESSION_TOO_LONG));
        assertTrue(contains(values, ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED));
        assertTrue(contains(values, ExpressionStudentErrorCode.COMPUTATION_LIMIT_EXCEEDED));
        assertTrue(contains(values, ExpressionStudentErrorCode.EVALUATION_ERROR));
    }

    @Test
    void contractErrorCode_hasAllRequiredCodes() {
        ExpressionContractErrorCode[] values = ExpressionContractErrorCode.values();

        assertTrue(contains(values, ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT));
        assertTrue(contains(values, ExpressionContractErrorCode.MISSING_CORRECT_ANSWER));
        assertTrue(contains(values, ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG));
        assertTrue(contains(values, ExpressionContractErrorCode.COMPUTATION_BUDGET_EXHAUSTED));
    }

    @Test
    void status_hasTechnicalFailure() {
        // TECHNICAL_FAILURE is a status but not returned directly by validate()
        // It's thrown as ExpressionTechnicalFailureException
        assertTrue(contains(ExpressionValidationStatus.values(), ExpressionValidationStatus.TECHNICAL_FAILURE));
    }

    private <T> boolean contains(T[] array, T value) {
        for (T element : array) {
            if (element.equals(value)) return true;
        }
        return false;
    }
}
