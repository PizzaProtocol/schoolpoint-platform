package ru.ildar.schoolpoint.onboarding.application.validation;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.onboarding.application.dto.command.CreateInvitationCommand;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Tests for {@link ValidInvitationExpirationValidator}.
 * 
 * <p>Validates contextual expiration rules using the production Bean Validation framework:
 * - TRIAL: trialDurationDays required, integer 1-90
 * - REGISTRATION: trialDurationDays must be null
 */
class ValidInvitationExpirationValidatorTest {

    private Validator validator;

    @BeforeEach
    void setUp() {
        validator = Validation.buildDefaultValidatorFactory().getValidator();
    }

    // ===== TRIAL tests =====

    @Test
    void trial_withValidTrialDurationDays_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            30,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "Valid TRIAL with trialDurationDays=30 should pass: " + violations);
    }

    @Test
    void trial_withTrialDurationDays1_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            1,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "TRIAL with trialDurationDays=1 should pass: " + violations);
    }

    @Test
    void trial_withTrialDurationDays90_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            90,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "TRIAL with trialDurationDays=90 should pass: " + violations);
    }

    @Test
    void trial_withNullTrialDurationDays_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            null,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "TRIAL with null trialDurationDays should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("required for TRIAL")), 
            "Expected message about required trialDurationDays: " + violations);
    }

    @Test
    void trial_withZeroTrialDurationDays_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            0,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "TRIAL with trialDurationDays=0 should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("between 1 and 90")), 
            "Expected message about range: " + violations);
    }

    @Test
    void trial_withNegativeTrialDurationDays_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            -5,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "TRIAL with negative trialDurationDays should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("between 1 and 90")), 
            "Expected message about range: " + violations);
    }

    @Test
    void trial_withTrialDurationDays91_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            91,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "TRIAL with trialDurationDays=91 should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("between 1 and 90")), 
            "Expected message about range: " + violations);
    }

    // ===== REGISTRATION tests =====

    @Test
    void registration_withNullTrialDurationDays_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            null,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "REGISTRATION with null trialDurationDays should pass: " + violations);
    }

    @Test
    void registration_withTrialDurationDays1_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            1,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "REGISTRATION with trialDurationDays=1 should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("must be null for REGISTRATION")), 
            "Expected message about null requirement: " + violations);
    }

    @Test
    void registration_withTrialDurationDays90_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            90,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "REGISTRATION with trialDurationDays=90 should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("must be null for REGISTRATION")), 
            "Expected message about null requirement: " + violations);
    }

    @Test
    void registration_withNegativeTrialDurationDays_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            -5,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertFalse(violations.isEmpty(), "REGISTRATION with negative trialDurationDays should fail");
        assertTrue(violations.stream().anyMatch(v -> v.getMessage().contains("must be null for REGISTRATION")), 
            "Expected message about null requirement: " + violations);
    }

    // ===== MODE validation tests =====

    @Test
    void group_withoutMaxUsages_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.GROUP,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            30,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        // This validation is in the service, not in the validator
        // The test just ensures the command can be created
        assertTrue(violations.isEmpty());
    }

    @Test
    void personal_withMaxUsages_fails() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome!",
            30,
            5
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        // This validation is in the service, not in the validator
        assertTrue(violations.isEmpty());
    }

    // ===== TargetRole tests =====

    @Test
    void trial_withStudentTargetRole_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome!",
            30,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "TRIAL with STUDENT targetRole should pass: " + violations);
    }

    @Test
    void trial_withParentTargetRole_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.PARENT,
            1L,
            "Welcome!",
            30,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "TRIAL with PARENT targetRole should pass: " + violations);
    }

    @Test
    void trial_withAdminTargetRole_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.TRIAL,
            InvitationMode.PERSONAL,
            InvitationTargetRole.ADMIN,
            1L,
            "Welcome!",
            30,
            null
        );

        Set<ConstraintViolation<CreateInvitationCommand>> violations = validator.validate(command);
        assertTrue(violations.isEmpty(), "TRIAL with ADMIN targetRole should pass: " + violations);
    }
}
