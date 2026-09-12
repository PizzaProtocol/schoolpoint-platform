-- =============================================================================
-- V174: Exercise References — snapshot-based Exercise ↔ Activity linkage
-- =============================================================================
-- Introduces the exercise_references table that stores immutable JSONB
-- snapshots of Exercises when they are attached to Activities.
--
-- Invariants:
--   - Each Activity may have at most ONE ExerciseReference (1:1 mapping).
--   - original_exercise_id has NO FK constraint — allows library soft/hard
--     deletes without breaking Activity renders.
--   - snapshot is a complete, self-contained JSONB blob that is the SOLE
--     source of truth for rendering student assignments.
--   - Once created, the snapshot NEVER changes (immutability).
-- =============================================================================

CREATE TABLE exercise_references (
    id                      BIGSERIAL       PRIMARY KEY,
    original_exercise_id    BIGINT          NULL,           -- provenance only, no FK
    activity_id             BIGINT          NOT NULL UNIQUE, -- 1:1 with activity
    captured_at             TIMESTAMPTZ     NOT NULL DEFAULT now(),
    snapshot_schema_version INTEGER         NOT NULL DEFAULT 1,
    snapshot                JSONB           NOT NULL,
    -- Audit fields (matching ContentBaseEntity pattern)
    created_at              TIMESTAMPTZ     NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ     NOT NULL DEFAULT now(),
    created_by              BIGINT          NOT NULL,
    updated_by              BIGINT          NOT NULL,
    version                 BIGINT          NOT NULL DEFAULT 0,
    deleted_at              TIMESTAMPTZ     NULL,
    is_deleted              BOOLEAN         NOT NULL DEFAULT false
);

-- FK to activity (DEFERRABLE for transactional inserts)
ALTER TABLE exercise_references
    ADD CONSTRAINT fk_er_activity
    FOREIGN KEY (activity_id) REFERENCES activity(id)
    ON DELETE RESTRICT;

-- Index for provenance lookups ("find all references for library exercise X")
CREATE INDEX idx_er_original_exercise_id
    ON exercise_references(original_exercise_id)
    WHERE original_exercise_id IS NOT NULL;

-- Index for soft-delete filtering
CREATE INDEX idx_er_activity_id_active
    ON exercise_references(activity_id)
    WHERE is_deleted = false;

-- Add exercise_reference_id to activities (nullable for backward compat)
ALTER TABLE activity
    ADD COLUMN exercise_reference_id BIGINT NULL;

ALTER TABLE activity
    ADD CONSTRAINT fk_a_exercise_reference
    FOREIGN KEY (exercise_reference_id) REFERENCES exercise_references(id)
    ON DELETE SET NULL;

CREATE INDEX idx_activity_exercise_reference_id
    ON activity(exercise_reference_id)
    WHERE exercise_reference_id IS NOT NULL;

-- =========================================================================
-- NOTE: We intentionally do NOT:
--   - Drop activity.exercise_id (deprecated but kept for rollback safety)
--   - NOT NULL constraint on exercise_reference_id (existing rows have null)
--   - Backfill existing linkages (separate data migration in V175)
-- =========================================================================
