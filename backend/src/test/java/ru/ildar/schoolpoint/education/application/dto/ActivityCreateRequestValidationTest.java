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

@DisplayName("ActivityCreateRequest: validation scoring metadata")
class ActivityCreateRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            validator = factory.getValidator();
        }
    }

    private ActivityCreateRequest buildValidRequest() {
        return new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                10,
                1
        );
    }

    @Test
    @DisplayName("Valid request with difficulty=EASY and basePoints=10 passes validation")
    void validRequestPasses() {
        ActivityCreateRequest request = buildValidRequest();

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("difficulty=null fails validation")
    void difficultyNullFails() {
        ActivityCreateRequest request = buildValidRequest();
        request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                null,
                10,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("difficulty"));
    }

    @Test
    @DisplayName("difficulty=\"\" fails validation")
    void difficultyEmptyFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "",
                10,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("difficulty"));
    }

    @Test
    @DisplayName("difficulty=\"   \" (whitespace) fails validation")
    void difficultyWhitespaceFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "   ",
                10,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("difficulty"));
    }

    @Test
    @DisplayName("basePoints=null fails validation")
    void basePointsNullFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                null,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("basePoints"));
    }

    @Test
    @DisplayName("basePoints=0 fails validation")
    void basePointsZeroFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                0,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("basePoints"));
    }

    @Test
    @DisplayName("basePoints=-1 fails validation")
    void basePointsNegativeFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                -1,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("basePoints"));
    }

    @Test
    @DisplayName("basePoints=1 passes validation")
    void basePointsOnePasses() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                1,
                1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("sortOrder=null passes validation (backend auto-computes)")
    void sortOrderNullPasses() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                10,
                null
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("sortOrder=0 fails validation")
    void sortOrderZeroFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                10,
                0
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("sortOrder"));
    }

    @Test
    @DisplayName("sortOrder=-1 fails validation")
    void sortOrderNegativeFails() {
        ActivityCreateRequest request = new ActivityCreateRequest(
                1L,
                "Test Activity",
                "Description",
                "QUIZ",
                null,
                null,
                null,
                "EASY",
                10,
                -1
        );

        Set<ConstraintViolation<ActivityCreateRequest>> violations = validator.validate(request);

        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("sortOrder"));
    }
}
