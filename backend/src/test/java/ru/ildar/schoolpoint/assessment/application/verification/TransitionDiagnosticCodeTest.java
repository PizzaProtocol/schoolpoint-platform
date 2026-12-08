package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;

import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionDiagnosticCode;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionResult;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты enum {@link TransitionDiagnosticCode} на полноту и согласованность.
 */
class TransitionDiagnosticCodeTest {

    @Test
    void allCodesHaveUniqueCodeStrings() {
        Set<String> codes = new java.util.HashSet<>();
        for (TransitionDiagnosticCode c : TransitionDiagnosticCode.values()) {
            assertTrue(codes.add(c.getCode()), "Duplicate code string: " + c.getCode());
        }
        assertEquals(TransitionDiagnosticCode.values().length, codes.size());
    }

    @Test
    void allCodesHaveNonEmptyDefaultMessage() {
        for (TransitionDiagnosticCode c : TransitionDiagnosticCode.values()) {
            assertNotNull(c.getDefaultMessage(), "Default message must not be null for " + c);
            assertFalse(c.getDefaultMessage().isEmpty(), "Default message must not be empty for " + c);
        }
    }

    @Test
    void allCodesMapToValidTransitionResult() {
        for (TransitionDiagnosticCode c : TransitionDiagnosticCode.values()) {
            TransitionResult result = c.getTransitionResult();
            assertNotNull(result, "Code " + c + " must map to a TransitionResult");
        }
    }

    @Test
    void allTransitionResultsHaveAtLeastOneCode() {
        for (TransitionResult result : TransitionResult.values()) {
            boolean hasCode = false;
            for (TransitionDiagnosticCode c : TransitionDiagnosticCode.values()) {
                if (c.getTransitionResult() == result) {
                    hasCode = true;
                    break;
                }
            }
            assertTrue(hasCode, "TransitionResult " + result + " must have at least one diagnostic code");
        }
    }

    @Test
    void technicalFailureCodesMapCorrectly() {
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_STEP_TECHNICAL_FAILURE.getTransitionResult());
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_EQUIVALENCE_TECHNICAL_FAILURE.getTransitionResult());
        assertEquals(TransitionResult.TECHNICAL_FAILURE, TransitionDiagnosticCode.TF_BUDGET_EXHAUSTED.getTransitionResult());
    }

    @Test
    void notEvaluatableCodesMapCorrectly() {
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_STEP_PARSE_FAILED.getTransitionResult());
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_STEP_PARSED_NOT_EVALUABLE.getTransitionResult());
        assertEquals(TransitionResult.NOT_EVALUABLE, TransitionDiagnosticCode.NE_EQUIVALENCE_NOT_EVALUABLE.getTransitionResult());
    }

    @Test
    void unsupportedCodesMapCorrectly() {
        assertEquals(TransitionResult.UNSUPPORTED, TransitionDiagnosticCode.US_NO_MATCHING_RULE.getTransitionResult());
        assertEquals(TransitionResult.UNSUPPORTED, TransitionDiagnosticCode.US_RULE_LIMITED.getTransitionResult());
        assertEquals(TransitionResult.UNSUPPORTED, TransitionDiagnosticCode.US_RULE_RESERVED.getTransitionResult());
        assertEquals(TransitionResult.UNSUPPORTED, TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS.getTransitionResult());
    }

    @Test
    void invalidCodesMapCorrectly() {
        assertEquals(TransitionResult.INVALID, TransitionDiagnosticCode.INV_EQUIVALENCE_NOT_EQUAL.getTransitionResult());
    }

    @Test
    void validCodesMapCorrectly() {
        assertEquals(TransitionResult.VALID, TransitionDiagnosticCode.VAL_RULE_MATCHED_EQUIVALENT.getTransitionResult());
    }

    @Test
    void unsupportedCodesSetIsComplete() {
        Set<TransitionDiagnosticCode> unsupportedCodes = TransitionDiagnosticCode.UNSUPPORTED_CODES;
        assertEquals(4, unsupportedCodes.size());
        assertTrue(unsupportedCodes.contains(TransitionDiagnosticCode.US_NO_MATCHING_RULE));
        assertTrue(unsupportedCodes.contains(TransitionDiagnosticCode.US_RULE_LIMITED));
        assertTrue(unsupportedCodes.contains(TransitionDiagnosticCode.US_RULE_RESERVED));
        assertTrue(unsupportedCodes.contains(TransitionDiagnosticCode.US_IDENTICAL_EXPRESSIONS));
    }

    @Test
    void totalCodeCountIsTwelve() {
        // 3 TECHNICAL_FAILURE + 3 NOT_EVALUABLE + 4 UNSUPPORTED + 1 INVALID + 1 VALID = 12
        assertEquals(12, TransitionDiagnosticCode.values().length);
    }

    @Test
    void fromCode_returnsNullForUnknown() {
        assertNull(TransitionDiagnosticCode.fromCode("UNKNOWN_CODE"));
        assertNull(TransitionDiagnosticCode.fromCode(null));
        assertNull(TransitionDiagnosticCode.fromCode(""));
    }
}
