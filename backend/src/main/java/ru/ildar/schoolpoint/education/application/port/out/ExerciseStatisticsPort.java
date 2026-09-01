package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;

/**
 * Outbound port for fetching aggregated exercise statistics.
 *
 * <p>Decouples the Education module from the Assessment module internals.
 * Implementations reside in the Assessment module (adapter layer).
 */
public interface ExerciseStatisticsPort {

    /**
     * Returns aggregated stats (question count, total points, average difficulty)
     * for the given exercise IDs.
     *
     * @param exerciseIds collection of exercise IDs to query
     * @return map exerciseId → stats projection; exercises with no questions are absent
     */
    Map<Long, ExerciseStatsProjection> getStatsForExerciseIds(Collection<Long> exerciseIds);

    /**
     * Returns aggregated stats for a single exercise.
     *
     * @param exerciseId the exercise ID to query
     * @return stats projection, or empty if the exercise has no questions
     */
    Optional<ExerciseStatsProjection> getStatsForExerciseId(Long exerciseId);
}
