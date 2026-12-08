package ru.ildar.schoolpoint.onboarding.application.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Validates contextual expiration rules for invitations based on their type.
 * 
 * <p>Rules:
 * - TRIAL: trialDurationDays is required, must be integer 1-90
 * - REGISTRATION: trialDurationDays must be null
 * 
 * <p>Usage:
 * <pre>{@code
 * @ValidInvitationExpiration(invitationTypeField = "type", trialDurationDaysField = "trialDurationDays")
 * public record CreateInvitationCommand(
 *     String email,
 *     InvitationType type,
 *     InvitationMode mode,
 *     InvitationTargetRole targetRole,
 *     Integer trialDurationDays,
 *     Long organizationId
 * ) {}
 * }</pre>
 */
@Documented
@Constraint(validatedBy = ValidInvitationExpirationValidator.class)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidInvitationExpiration {

    String message() default "Invalid expiration configuration for invitation type";

    String invitationTypeField() default "type";

    String trialDurationDaysField() default "trialDurationDays";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
