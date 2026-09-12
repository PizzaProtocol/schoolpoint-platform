package ru.ildar.schoolpoint.education.domain.model;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;
import java.util.UUID;

/**
 * Complete, immutable snapshot of an Exercise at the moment it was attached
 * to an Activity. Stored as JSONB in {@link ExerciseReference#snapshot}.
 *
 * <p>This record is the SOLE source of truth for rendering student assignments.
 * All data is denormalized: topic names, subject names, and question content
 * are baked in so that deleting or renaming library entities has zero effect
 * on existing Activity renders.
 *
 * <p>Schema versioning: {@link #schemaVersion} allows forward-compatible
 * deserialization if the schema evolves.
 */
public record ExerciseSnapshotV1(
    @JsonProperty("schemaVersion") int schemaVersion,

    // ── Exercise metadata ──────────────────────────────────────────────────
    @JsonProperty("exerciseId") Long exerciseId,
    @JsonProperty("code") String code,
    @JsonProperty("title") String title,
    @JsonProperty("description") String description,
    @JsonProperty("exerciseType") String exerciseType,
    @JsonProperty("status") String status,
    @JsonProperty("basePoints") Integer basePoints,
    @JsonProperty("estimatedTimeMinutes") Integer estimatedTimeMinutes,
    @JsonProperty("purpose") String purpose,
    @JsonProperty("language") String language,
    @JsonProperty("visibilityScope") String visibilityScope,

    // ── Denormalized dictionary data ───────────────────────────────────────
    @JsonProperty("subject") SubjectSnapshot subject,
    @JsonProperty("topics") List<TopicSnapshot> topics,
    @JsonProperty("grades") List<Long> gradeIds,
    @JsonProperty("tags") List<UUID> tagIds,

    // ── Questions (frozen at snapshot time) ────────────────────────────────
    @JsonProperty("questions") List<QuestionSnapshot> questions,

    // ── Statistics (pre-computed) ──────────────────────────────────────────
    @JsonProperty("stats") StatsSnapshot stats
) {
    /**
     * Current schema version. Bump this when the snapshot structure changes.
     */
    public static final int CURRENT_VERSION = 1;

    // ── Nested records ───────────────────────────────────────────────────

    /**
     * Denormalized Subject. Name is baked in so that renaming a Subject
     * in the Library does not break Activity renders.
     */
    public record SubjectSnapshot(
        @JsonProperty("id") Long id,
        @JsonProperty("name") String name
    ) {}

    /**
     * Denormalized Topic. Name is baked in so that renaming a Topic
     * in the Library does not break Activity renders.
     */
    public record TopicSnapshot(
        @JsonProperty("id") Long id,
        @JsonProperty("name") String name
    ) {}

    /**
     * Complete question snapshot. Contains all data needed to render
     * and auto-correct the assignment.
     */
    public record QuestionSnapshot(
        @JsonProperty("id") UUID id,
        @JsonProperty("title") String title,
        @JsonProperty("questionText") String questionText,
        @JsonProperty("explanation") String explanation,
        @JsonProperty("questionType") String questionType,
        @JsonProperty("difficultyLevel") Integer difficultyLevel,
        @JsonProperty("points") Integer points,
        @JsonProperty("options") List<OptionSnapshot> options,
        @JsonProperty("contentJson") String contentJson
    ) {}

    /**
     * Answer option for choice-based questions.
     */
    public record OptionSnapshot(
        @JsonProperty("id") UUID id,
        @JsonProperty("text") String text,
        @JsonProperty("isCorrect") boolean isCorrect,
        @JsonProperty("orderNumber") int orderNumber
    ) {}

    /**
     * Pre-computed exercise statistics.
     */
    public record StatsSnapshot(
        @JsonProperty("questionsCount") long questionsCount,
        @JsonProperty("totalPoints") long totalPoints,
        @JsonProperty("averageDifficultyLevel") Double averageDifficultyLevel
    ) {}
}
