package ru.ildar.schoolpoint.education.domain.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("LessonReadinessEvaluator: MIN_EXERCISES formula actual >= required")
class LessonReadinessEvaluatorTest {

    @ParameterizedTest(name = "required=5, actual={0} -> satisfied={1}")
    @CsvSource({
            "0, false",
            "1, false",
            "4, false",
            "5, true",
            "6, true",
            "10, true"
    })
    void minExercisesMatrix(long actual, boolean expectedSatisfied) {
        LessonReadinessEvaluator.ExercisesProgress progress =
                LessonReadinessEvaluator.evaluateExercises(5, actual);

        assertThat(progress.required()).isEqualTo(5);
        assertThat(progress.actual()).isEqualTo((int) actual);
        assertThat(progress.satisfied()).isEqualTo(expectedSatisfied);
    }

    @Test
    @DisplayName("required=0 is trivially satisfied even with no exercises")
    void zeroRequiredAlwaysSatisfied() {
        assertThat(LessonReadinessEvaluator.evaluateExercises(0, 0).satisfied()).isTrue();
    }

    @Test
    @DisplayName("systemReady mirrors the single mandatory criterion")
    void systemReadyMirrorsExercises() {
        assertThat(LessonReadinessEvaluator.evaluateSystemReady(true)).isTrue();
        assertThat(LessonReadinessEvaluator.evaluateSystemReady(false)).isFalse();
    }
}
