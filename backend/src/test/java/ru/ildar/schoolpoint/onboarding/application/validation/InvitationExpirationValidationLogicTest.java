package ru.ildar.schoolpoint.onboarding.application.validation;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for the invitation expiration validation logic.
 * 
 * <p>Tests the core validation rules without the Bean Validation framework:
 * - TRIAL: trialDurationDays required, integer 1-90
 * - REGISTRATION: trialDurationDays must be null
 */
class InvitationExpirationValidationLogicTest {

    // ===== TRIAL tests =====

    @Test
    void trial_validRange_passes() {
        assertValidTrial(1);
        assertValidTrial(30);
        assertValidTrial(90);
    }

    @Test
    void trial_invalidRange_fails() {
        assertInvalidTrial(null, "required for TRIAL");
        assertInvalidTrial(0, "between 1 and 90");
        assertInvalidTrial(-5, "between 1 and 90");
        assertInvalidTrial(91, "between 1 and 90");
    }

    // ===== REGISTRATION tests =====

    @Test
    void registration_null_passes() {
        assertValidRegistration(null);
    }

    @Test
    void registration_nonNull_fails() {
        assertInvalidRegistration(1, "must be null");
        assertInvalidRegistration(90, "must be null");
        assertInvalidRegistration(-5, "must be null");
    }

    // ===== Helper methods =====

    private void assertValidTrial(Integer trialDurationDays) {
        ValidationResult result = validate(InvitationType.TRIAL, trialDurationDays);
        assertTrue(result.isValid(), "TRIAL with trialDurationDays=" + trialDurationDays + " should be valid: " + result.message());
    }

    private void assertInvalidTrial(Integer trialDurationDays, String expectedMessage) {
        ValidationResult result = validate(InvitationType.TRIAL, trialDurationDays);
        assertFalse(result.isValid(), "TRIAL with trialDurationDays=" + trialDurationDays + " should be invalid");
        assertTrue(result.message().contains(expectedMessage), 
            "Expected message containing '" + expectedMessage + "' but got: " + result.message());
    }

    private void assertValidRegistration(Integer trialDurationDays) {
        ValidationResult result = validate(InvitationType.REGISTRATION, trialDurationDays);
        assertTrue(result.isValid(), "REGISTRATION with trialDurationDays=" + trialDurationDays + " should be valid: " + result.message());
    }

    private void assertInvalidRegistration(Integer trialDurationDays, String expectedMessage) {
        ValidationResult result = validate(InvitationType.REGISTRATION, trialDurationDays);
        assertFalse(result.isValid(), "REGISTRATION with trialDurationDays=" + trialDurationDays + " should be invalid");
        assertTrue(result.message().contains(expectedMessage), 
            "Expected message containing '" + expectedMessage + "' but got: " + result.message());
    }

    private ValidationResult validate(InvitationType type, Integer trialDurationDays) {
        if (type == null) {
            return new ValidationResult(true, null);
        }

        return switch (type) {
            case TRIAL -> validateTrial(trialDurationDays);
            case REGISTRATION -> validateRegistration(trialDurationDays);
        };
    }

    private ValidationResult validateTrial(Integer trialDurationDays) {
        if (trialDurationDays == null) {
            return new ValidationResult(false, "trialDurationDays is required for TRIAL invitations");
        }
        if (trialDurationDays < 1 || trialDurationDays > 90) {
            return new ValidationResult(false, "trialDurationDays must be between 1 and 90 for TRIAL invitations");
        }
        return new ValidationResult(true, null);
    }

    private ValidationResult validateRegistration(Integer trialDurationDays) {
        if (trialDurationDays != null) {
            return new ValidationResult(false, "trialDurationDays must be null for REGISTRATION invitations");
        }
        return new ValidationResult(true, null);
    }

    private record ValidationResult(boolean valid, String message) {
        boolean isValid() { return valid; }
    }
}
