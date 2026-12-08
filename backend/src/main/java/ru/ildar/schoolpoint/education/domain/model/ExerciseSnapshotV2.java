package ru.ildar.schoolpoint.education.domain.model;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;
import java.util.UUID;

/**
 * Complete, immutable snapshot of an Exercise at the moment it was attached
 * to an Activity. Stored as JSONB in {@link ExerciseReference#snapshot}.
 *
 * <p>This is VERSION 2 of the snapshot schema. It fully preserves the structure
 * of complex questions with multiple Tasks, each with their own Options.
 *
 * <p>Schema versioning: {@link #schemaVersion} allows forward-compatible
 * deserialization if the schema evolves.
 *
 * <p>Key differences from V1:
 * <ul>
 *   <li>Questions contain a list of Tasks instead of flat options</li>
 *   <li>Each Task has its own Options, taskType, contentJson, generalExplanation, stepByStepSolution</li>
 *   <li>Legacy flat options field is kept for backward compatibility (populated from primary task)</li>
 * </ul>
 */
public record ExerciseSnapshotV2(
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
    @JsonProperty("questions") List<QuestionSnapshotV2> questions,

    // ── Statistics (pre-computed) ──────────────────────────────────────────
    @JsonProperty("stats") StatsSnapshot stats
) {
    /**
     * Current schema version for V2 snapshots.
     */
    public static final int CURRENT_VERSION = 2;

    // ── Compact constructor: defensive copies for all collections ───────────
    public ExerciseSnapshotV2 {
        topics = topics != null ? List.copyOf(topics) : List.of();
        gradeIds = gradeIds != null ? List.copyOf(gradeIds) : List.of();
        tagIds = tagIds != null ? List.copyOf(tagIds) : List.of();
        questions = questions != null ? List.copyOf(questions) : List.of();
    }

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
     * Complete question snapshot for V2. Contains Tasks with full structure
     * including per-task options, contentJson, explanations, and solutions.
     */
    public record QuestionSnapshotV2(
        @JsonProperty("id") UUID id,
        @JsonProperty("title") String title,
        @JsonProperty("questionText") String questionText,
        @JsonProperty("explanation") String explanation,
        @JsonProperty("questionType") String questionType,
        @JsonProperty("difficultyLevel") Integer difficultyLevel,
        @JsonProperty("points") Integer points,
        @JsonProperty("contentJson") String contentJson,

        // V2: Tasks with full structure (replaces flat options)
        @JsonProperty("tasks") List<TaskSnapshot> tasks,

        // V1 compatibility: flat options from primary task (position = 1)
        @JsonProperty("options") List<OptionSnapshot> options
    ) {
        // Compact constructor: defensive copies for all collections
        public QuestionSnapshotV2 {
            tasks = tasks != null ? List.copyOf(tasks) : List.of();
            options = options != null ? List.copyOf(options) : List.of();
        }
    }

    /**
     * Task snapshot within a question. Each task represents a sub-question
     * or component with its own type, content, and options.
     */
    public record TaskSnapshot(
        @JsonProperty("id") UUID id,
        @JsonProperty("position") int position,
        @JsonProperty("taskType") String taskType,
        @JsonProperty("content") String content,
        @JsonProperty("contentJson") String contentJson,
        @JsonProperty("generalExplanation") String generalExplanation,
        @JsonProperty("stepByStepSolution") String stepByStepSolution,
        @JsonProperty("options") List<OptionSnapshot> options
    ) {
        // Compact constructor: defensive copies for all collections
        public TaskSnapshot {
            options = options != null ? List.copyOf(options) : List.of();
        }
    }

    /**
     * Answer option for choice-based and simple-value tasks.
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