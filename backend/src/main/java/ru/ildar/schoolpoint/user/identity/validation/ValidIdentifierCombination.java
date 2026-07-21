package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Class-level validator: at least one of {@code email} or {@code username}
 * must be present on the annotated bean.
 *
 * <p>The validator reflectively reads two String properties whose names are
 * configurable via {@link #emailField()} and {@link #usernameField()}.
 */
@Documented
@Constraint(validatedBy = ValidIdentifierCombinationValidator.class)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidIdentifierCombination {

    String message() default "At least one of email or username must be provided";

    String emailField() default "email";

    String usernameField() default "username";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
