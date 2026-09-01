-- V154: Backfill question.exercise_id from activity.exercise_id.
-- After V153, every activity with questions has an exercise_id.

UPDATE question q
SET exercise_id = a.exercise_id
FROM activity a
WHERE q.activity_id = a.id
  AND q.exercise_id IS NULL
  AND a.exercise_id IS NOT NULL;

-- Validation: all questions must have exercise_id after backfill
DO $$
DECLARE
    orphan_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM question
    WHERE exercise_id IS NULL AND is_deleted = FALSE;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'V154 validation failed: % active questions still have NULL exercise_id', orphan_count;
    END IF;
END $$;
