-- =============================================================================
-- V221: Add idempotency key support to student_question_attempts
-- =============================================================================
-- Adds idempotency key column and partial unique index for Snapshot Submit
-- idepotency protection.
-- =============================================================================

-- 1. Add idempotency_key column
ALTER TABLE student_question_attempts
    ADD COLUMN idempotency_key UUID NULL;

-- 2. Add max_points column (required for accurate SnapshotAttemptResult reconstruction)
ALTER TABLE student_question_attempts
    ADD COLUMN max_points INT NULL;

-- 3. Add XP gain result columns (required for exact SnapshotAttemptResult reconstruction)
ALTER TABLE student_question_attempts
    ADD COLUMN xp_awarded BOOLEAN NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN xp_gain_previous_level INT NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN xp_gain_current_level INT NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN xp_gain_level_up BOOLEAN NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN xp_gain_xp_earned INT NULL;

ALTER TABLE student_question_attempts
    ADD COLUMN xp_gain_total_xp BIGINT NULL;

-- 4. Partial unique index for Snapshot idempotency
-- Unique per student per idempotency key, only for SNAPSHOT attempts with non-null key
CREATE UNIQUE INDEX uq_sqa_idempotency_key_per_student
    ON student_question_attempts (student_profile_id, idempotency_key)
    WHERE attempt_source = 'SNAPSHOT'
      AND idempotency_key IS NOT NULL;

-- =============================================================================
-- Validation queries (for manual verification after migration)
-- =============================================================================
-- 1. Column exists and nullable
--    SELECT column_name, is_nullable FROM information_schema.columns 
--    WHERE table_name = 'student_question_attempts' 
--    AND column_name IN ('idempotency_key', 'max_points', 'xp_awarded', 
--                        'xp_gain_previous_level', 'xp_gain_current_level', 
--                        'xp_gain_level_up', 'xp_gain_xp_earned', 'xp_gain_total_xp');

-- 2. Index exists with correct predicate
--    SELECT indexname, indexdef FROM pg_indexes 
--    WHERE tablename = 'student_question_attempts' 
--    AND indexname = 'uq_sqa_idempotency_key_per_student';

-- 3. Snapshot attempts with key are unique per student
--    SELECT student_profile_id, idempotency_key, COUNT(*) 
--    FROM student_question_attempts 
--    WHERE attempt_source = 'SNAPSHOT' AND idempotency_key IS NOT NULL
--    GROUP BY student_profile_id, idempotency_key 
--    HAVING COUNT(*) > 1;
