package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Field-level validator: an email, if present, must match the platform email
 * contract. Blank/null values are accepted to support child accounts without
 * email; presence is enforced separately by {@link ValidIdentifierCombination}.
 */
@Documented
@Constraint(validatedBy = ValidEmailIfPresentValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidEmailIfPresent {

    String message() default "Invalid email format";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
