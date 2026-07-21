package ru.ildar.schoolpoint.subjects.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@NotBlank(message = "{validation.subject.name.blank}")
@Size(min = 2, max = 100, message = "{validation.subject.name.size}")
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Documented
@Constraint(validatedBy = {})
public @interface ValidSubjectName {

    String message() default "{validation.subject.name.blank}";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
