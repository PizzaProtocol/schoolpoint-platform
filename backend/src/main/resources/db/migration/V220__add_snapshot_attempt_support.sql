-- =============================================================================
-- V220: Add Snapshot Attempt Support to student_question_attempts
-- =============================================================================
-- Extends the single student_question_attempts table to support both
-- Legacy (question_id) and Snapshot-based (exercise_reference_id + question_snapshot_id)
-- attempts in one table, distinguished by attempt_source.
--
-- Invariants enforced by CHECK constraint:
--   LEGACY: question_id required, exercise_reference_id/question_snapshot_id NULL,
--           answer required, answer_payload NULL
--   SNAPSHOT: exercise_reference_id + question_snapshot_id required,
--             question_id/answer NULL, answer_payload required
-- =============================================================================

-- 1.1. Add new columns
ALTER TABLE student_question_attempts
    ADD COLUMN attempt_source VARCHAR(20) NOT NULL DEFAULT 'LEGACY';

ALTER TABLE student_question_attempts
    ADD COLUMN exercise_reference_id BIGINT NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN question_snapshot_id UUID NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN answer_payload TEXT NULL;

-- 1.2. Make question_id and answer nullable for Snapshot attempts
ALTER TABLE student_question_attempts
    ALTER COLUMN question_id DROP NOT NULL;

ALTER TABLE student_question_attempts
    ALTER COLUMN answer DROP NOT NULL;

-- 1.3. Remove default from attempt_source (explicit value required on insert)
ALTER TABLE student_question_attempts
    ALTER COLUMN attempt_source DROP DEFAULT;

-- 1.4. Add FK to exercise_references (ON DELETE RESTRICT to protect snapshot integrity)
ALTER TABLE student_question_attempts
    ADD CONSTRAINT fk_sqa_exercise_reference
    FOREIGN KEY (exercise_reference_id) REFERENCES exercise_references(id)
    ON DELETE RESTRICT;

-- 1.5. Add CHECK constraint for mutual exclusivity of Legacy vs Snapshot fields
ALTER TABLE student_question_attempts
    ADD CONSTRAINT chk_attempt_source_consistency CHECK (
        (
            attempt_source = 'LEGACY'
            AND question_id IS NOT NULL
            AND exercise_reference_id IS NULL
            AND question_snapshot_id IS NULL
            AND answer IS NOT NULL
            AND answer_payload IS NULL
        )
        OR
        (
            attempt_source = 'SNAPSHOT'
            AND question_id IS NULL
            AND exercise_reference_id IS NOT NULL
            AND question_snapshot_id IS NOT NULL
            AND answer IS NULL
            AND answer_payload IS NOT NULL
        )
    );

-- 1.6. Partial index for finding previous correct Snapshot attempts (XP deduplication)
CREATE INDEX idx_sqa_snapshot_correct
    ON student_question_attempts (student_profile_id, exercise_reference_id, question_snapshot_id)
    WHERE attempt_source = 'SNAPSHOT'
  AND correct = TRUE;

-- 1.7. Index for Snapshot attempt lookup by exercise_reference_id
CREATE INDEX idx_sqa_exercise_reference_id
    ON student_question_attempts (exercise_reference_id)
    WHERE exercise_reference_id IS NOT NULL;

-- =============================================================================
-- Validation queries (for manual verification after migration)
-- =============================================================================
-- 1. All existing rows should have attempt_source = 'LEGACY'
--    SELECT attempt_source, COUNT(*) FROM student_question_attempts GROUP BY attempt_source;
--
-- 2. Legacy rows satisfy LEGACY branch of CHECK
--    SELECT COUNT(*) FROM student_question_attempts
--    WHERE attempt_source = 'LEGACY'
--      AND question_id IS NOT NULL
--      AND exercise_reference_id IS NULL
--      AND question_snapshot_id IS NULL
--      AND answer IS NOT NULL
--      AND answer_payload IS NULL;
--
-- 3. No rows violate CHECK (should return 0 after constraint added)
--    (Constraint addition will fail if any row violates it)
