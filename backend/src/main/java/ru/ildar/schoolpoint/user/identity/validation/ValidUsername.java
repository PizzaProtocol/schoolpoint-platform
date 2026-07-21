package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Field-level validator: a username, if present, must match the platform
 * username contract (3-30 chars, {@code [a-zA-Z0-9_-]}, no {@code '@'}).
 * Blank/null values are accepted; presence is enforced separately by
 * {@link ValidIdentifierCombination}.
 */
@Documented
@Constraint(validatedBy = ValidUsernameValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidUsername {

    String message() default "Username must be 3-30 chars, letters/digits/_/- only and must not contain '@'";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
