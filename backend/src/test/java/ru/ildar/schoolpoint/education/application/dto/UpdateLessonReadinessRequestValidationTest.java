package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("UpdateLessonReadinessRequest: minExercises 0..1000 validation")
class UpdateLessonReadinessRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            validator = factory.getValidator();
        }
    }

    @Test
    @DisplayName("minExercises=5 passes validation")
    void validValuePasses() {
        assertThat(validator.validate(new UpdateLessonReadinessRequest(5))).isEmpty();
    }

    @Test
    @DisplayName("boundary values 0 and 1000 pass validation")
    void boundariesPass() {
        assertThat(validator.validate(new UpdateLessonReadinessRequest(0))).isEmpty();
        assertThat(validator.validate(new UpdateLessonReadinessRequest(1000))).isEmpty();
    }

    @Test
    @DisplayName("null minExercises fails validation")
    void nullFails() {
        Set<ConstraintViolation<UpdateLessonReadinessRequest>> violations =
                validator.validate(new UpdateLessonReadinessRequest(null));

        assertThat(violations).isNotEmpty();
    }

    @Test
    @DisplayName("negative minExercises fails validation")
    void negativeFails() {
        Set<ConstraintViolation<UpdateLessonReadinessRequest>> violations =
                validator.validate(new UpdateLessonReadinessRequest(-1));

        assertThat(violations).isNotEmpty();
    }

    @Test
    @DisplayName("minExercises above 1000 fails validation")
    void aboveMaxFails() {
        Set<ConstraintViolation<UpdateLessonReadinessRequest>> violations =
                validator.validate(new UpdateLessonReadinessRequest(1001));

        assertThat(violations).isNotEmpty();
    }
}
