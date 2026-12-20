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

/**
 * Юнит-тесты валидации поля {@code targetLessonsCount} в {@link TopicUpdateRequest}.
 * <p>
 * Правила: целое число 1..50 включительно или {@code null} (отсутствие поля = null).
 * Непринимаются: 0, 51, отрицательные, дробные, строки, булевы, массивы, объекты.
 */
@DisplayName("TopicUpdateRequest: targetLessonsCount validation")
class TopicUpdateRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            validator = factory.getValidator();
        }
    }

    private TopicUpdateRequest requestWith(Integer targetLessonsCount) {
        return new TopicUpdateRequest(
                "Тема",
                "Описание",
                1,
                10,
                targetLessonsCount
        );
    }

    @Test
    @DisplayName("targetLessonsCount=1 проходит валидацию")
    void validOnePasses() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(1));
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("targetLessonsCount=25 проходит валидацию")
    void validTwentyFivePasses() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(25));
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("targetLessonsCount=50 проходит валидацию")
    void validFiftyPasses() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(50));
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("targetLessonsCount=null проходит валидацию (поле опционально)")
    void nullPasses() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(null));
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("targetLessonsCount=0 не проходит валидацию")
    void zeroFails() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(0));
        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
    }

    @Test
    @DisplayName("targetLessonsCount=51 не проходит валидацию")
    void fiftyOneFails() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(51));
        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
    }

    @Test
    @DisplayName("targetLessonsCount=-1 не проходит валидацию")
    void minusOneFails() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(-1));
        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
    }

    @Test
    @DisplayName("targetLessonsCount=-50 не проходит валидацию")
    void minusFiftyFails() {
        Set<ConstraintViolation<TopicUpdateRequest>> violations =
                validator.validate(requestWith(-50));
        assertThat(violations)
                .isNotEmpty()
                .anyMatch(v -> v.getPropertyPath().toString().equals("targetLessonsCount"));
    }
}
