package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Validates that an email address is provided when the user's role requires it.
 *
 * <p>The email requirement policy is defined in {@link
 * ru.ildar.schoolpoint.authorization.security.model.RoleCode#requiresEmail()}.
 * Currently, email is required for all roles except {@code STUDENT}.
 *
 * <p>Validation produces a field-level error on the email property when
 * the role requires an email but none is provided. Unknown role values
 * cause a validation failure to prevent silent bypass.
 *
 * <p>Usage:
 * <pre>{@code
 * @EmailRequiredForRole(emailField = "email", roleField = "role")
 * public record CreateUserCommand(String email, String role) {}
 * }</pre>
 */
@Documented
@Constraint(validatedBy = EmailRequiredForRoleValidator.class)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface EmailRequiredForRole {

    String message() default "Email is required for this role";

    String emailField() default "email";

    String roleField() default "role";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}