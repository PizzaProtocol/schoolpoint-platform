-- =============================================================================
-- V172: Exercise Library — backfill exercise.subject_id
-- =============================================================================
-- Populates exercise.subject_id from the existing topic → PGS → subject chain.
--
-- Logic:
--   exercise.topic_id
--         ↓
--   topic.program_grade_subject_id
--         ↓
--   program_grade_subject.subject_id
--         ↓
--   exercise.subject_id
--
-- Rules:
--   - Only backfills non-deleted exercises (is_deleted = false)
--   - Exercises with topic_id = NULL: subject_id remains NULL
--   - Exercises with invalid/deleted topic: subject_id remains NULL (join returns no row)
--   - Exercises whose topic resolves to no PGS/subject: subject_id remains NULL
--
-- These NULL cases will be handled manually or in a later cleanup migration.
-- The target NOT NULL constraint will be added after verification.
-- =============================================================================

UPDATE exercise e
SET subject_id = sub.subject_id
FROM (
    SELECT e2.id AS exercise_id, pgs.subject_id
    FROM exercise e2
    JOIN topic t ON t.id = e2.topic_id
    JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
    WHERE e2.is_deleted = false
      AND e2.topic_id IS NOT NULL
) sub
WHERE e.id = sub.exercise_id
  AND e.is_deleted = false;

-- Report results for migration log
DO $$
DECLARE
    total_count INTEGER;
    backfilled_count INTEGER;
    null_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO total_count FROM exercise WHERE is_deleted = false;
    SELECT COUNT(*) INTO backfilled_count FROM exercise WHERE subject_id IS NOT NULL AND is_deleted = false;
    null_count := total_count - backfilled_count;

    RAISE NOTICE 'V172 subject_id backfill: total=%, backfilled=%, remaining NULL=%',
        total_count, backfilled_count, null_count;
END $$;
