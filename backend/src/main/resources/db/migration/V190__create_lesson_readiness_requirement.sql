-- =============================================================================
-- V190: Lesson Readiness Requirements — per-lesson MIN_EXERCISES threshold
-- =============================================================================
-- Introduces the lesson_readiness_requirement table: a 1:1 settings row per
-- lesson holding the minimum number of exercises required for the lesson to
-- be considered ready (first readiness criterion: MIN_EXERCISES).
--
-- Source-of-truth split (no duplicated state):
--   - requirements (min_exercises) -> this table (persisted);
--   - actual exercise count       -> computed from activity.exercise_id /
--                                    activity.exercise_reference_id (NOT stored);
--   - satisfied / systemReady     -> computed at read time (NOT stored).
--
-- No backfill: lessons without a row are treated as min_exercises = 0
-- (requirement trivially satisfied) by the read path (lazy default).
-- =============================================================================

CREATE TABLE lesson_readiness_requirement (
    id            BIGSERIAL   PRIMARY KEY,
    lesson_id     BIGINT      NOT NULL UNIQUE,
    min_exercises INTEGER     NOT NULL DEFAULT 0,
    -- Audit fields (matching ContentBaseEntity pattern)
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by    BIGINT      NOT NULL,
    updated_by    BIGINT      NOT NULL,
    version       BIGINT      NOT NULL DEFAULT 0,
    deleted_at    TIMESTAMPTZ NULL,
    is_deleted    BOOLEAN     NOT NULL DEFAULT false,
    CONSTRAINT chk_lrr_min_exercises_range CHECK (min_exercises BETWEEN 0 AND 1000)
);

-- Lifecycle bound to the lesson: deleting a lesson removes its requirements.
ALTER TABLE lesson_readiness_requirement
    ADD CONSTRAINT fk_lrr_lesson
    FOREIGN KEY (lesson_id) REFERENCES lesson(id)
    ON DELETE CASCADE;

-- 1:1 mapping for active rows (soft-delete aware, per project convention).
CREATE UNIQUE INDEX uq_lrr_lesson_active
    ON lesson_readiness_requirement(lesson_id)
    WHERE is_deleted = false;
