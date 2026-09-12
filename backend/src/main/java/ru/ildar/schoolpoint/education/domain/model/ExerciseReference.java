package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.time.Instant;

/**
 * Immutable snapshot of an Exercise at the moment it was attached to an Activity.
 *
 * <p>Invariants:
 * <ul>
 *   <li>Once created, the {@code snapshot} JSONB NEVER changes.</li>
 *   <li>Each Activity maps to exactly ONE ExerciseReference (1:1 via {@code activityId}).</li>
 *   <li>{@code originalExerciseId} is for analytics/provenance only; runtime rendering
 *       uses the snapshot exclusively.</li>
 *   <li>Deleting or archiving the source Exercise in the Library has zero effect
 *       on existing ExerciseReferences.</li>
 * </ul>
 */
@Entity
@Table(name = "exercise_references")
@Getter
public class ExerciseReference extends ContentBaseEntity {

    /**
     * Library exercise ID at snapshot time. No FK constraint — this is
     * provenance/analytics only. The source exercise may be soft-deleted
     * or hard-deleted without affecting this record.
     */
    @Column(name = "original_exercise_id")
    private Long originalExerciseId;

    /**
     * The Activity this snapshot serves. Unique constraint enforces 1:1 mapping.
     */
    @Column(name = "activity_id", nullable = false, unique = true)
    private Long activityId;

    /**
     * Timestamp when the snapshot was captured (immutable after creation).
     */
    @Column(name = "captured_at", nullable = false, updatable = false)
    private Instant capturedAt;

    /**
     * JSONB schema version for forward-compatible deserialization.
     */
    @Column(name = "snapshot_schema_version", nullable = false)
    private Integer snapshotSchemaVersion;

    /**
     * Complete, self-contained JSONB snapshot of the Exercise.
     * This is the SOLE source of truth for rendering student assignments.
     * Once created, this field NEVER changes.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot", nullable = false, columnDefinition = "jsonb", updatable = false)
    private String snapshot;

    /**
     * Protected no-arg constructor for JPA proxying.
     */
    protected ExerciseReference() {
    }

    /**
     * Primary factory method. All invariants enforced here.
     *
     * @param originalExerciseId   the library exercise ID (provenance)
     * @param activityId           the activity this snapshot serves
     * @param snapshotSchemaVersion the JSON schema version (currently 1)
     * @param snapshot             the complete JSONB snapshot
     * @param createdBy            the user who attached the exercise
     */
    public ExerciseReference(Long originalExerciseId,
                             Long activityId,
                             Integer snapshotSchemaVersion,
                             String snapshot,
                             Long createdBy) {
        this.originalExerciseId = originalExerciseId;
        this.activityId = activityId;
        this.snapshotSchemaVersion = snapshotSchemaVersion;
        this.snapshot = snapshot;
        this.capturedAt = Instant.now();
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    // ── No mutation methods — this entity is IMMUTABLE ─────────────────────
    // Intentionally: no update(), no setters, no markDeleted() override.
    // The snapshot field is annotated updatable = false at the column level.
}
