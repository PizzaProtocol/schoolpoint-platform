package ru.ildar.schoolpoint.education.application.dto;

/**
 * Aggregated exercise statistics projection.
 *
 * <p>Read-only DTO carrying computed metrics for an exercise:
 * question count, total points, and average difficulty level.
 *
 * <p>When an exercise has no questions:
 * <ul>
 *   <li>questionsCount = 0</li>
 *   <li>totalPoints = 0</li>
 *   <li>averageDifficultyLevel = null (not 0.0, to avoid skewing difficulty metrics)</li>
 * </ul>
 */
public record ExerciseStatsProjection(
        Long exerciseId,
        Long questionsCount,
        Long totalPoints,
        Double averageDifficultyLevel
) {
    /**
     * Returns an empty stats projection for exercises with no questions.
     */
    public static ExerciseStatsProjection empty(Long exerciseId) {
        return new ExerciseStatsProjection(exerciseId, 0L, 0L, null);
    }
}
