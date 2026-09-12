-- =============================================================================
-- V173: Exercise Library — backfill exercise_topics from exercise.topic_id
-- =============================================================================
-- Copies the existing single-topic relationship from exercise.topic_id
-- into the new exercise_topics junction table.
--
-- Rules:
--   - Only backfills non-deleted exercises (is_deleted = false)
--   - Only copies exercises with non-NULL topic_id
--   - Uses INSERT ... ON CONFLICT DO NOTHING for idempotency
--   - exercise.topic_id is PRESERVED (not removed)
-- =============================================================================

INSERT INTO exercise_topics (exercise_id, topic_id)
SELECT e.id, e.topic_id
FROM exercise e
WHERE e.topic_id IS NOT NULL
  AND e.is_deleted = false
ON CONFLICT (exercise_id, topic_id) DO NOTHING;

-- Report results for migration log
DO $$
DECLARE
    copied_count INTEGER;
    null_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO copied_count FROM exercise_topics;
    SELECT COUNT(*) INTO null_count FROM exercise
    WHERE topic_id IS NULL AND is_deleted = false;

    RAISE NOTICE 'V173 exercise_topics backfill: copied=%, exercises with NULL topic_id=%',
        copied_count, null_count;
END $$;
