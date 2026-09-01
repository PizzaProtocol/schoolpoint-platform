-- V153: Legacy Rescue — create Exercise records for activities that have questions.
-- Only targets activities referenced by at least one question (active or soft-deleted).
-- This ensures every question will have a valid exercise_id after V154 backfill.

-- Step 1: Create Exercise records for orphan activities with questions
INSERT INTO exercise (
    code, title, description, exercise_type, difficulty, base_points,
    status, usage_count, estimated_time_minutes, topic_id,
    created_at, updated_at, created_by, updated_by,
    version, is_deleted
)
SELECT
    'EXC-LEGACY-' || a.id,
    a.title,
    a.description,
    a.activity_type,
    a.difficulty,
    a.base_points,
    'DRAFT',
    0,
    NULL,
    NULL,
    a.created_at,
    a.updated_at,
    a.created_by,
    a.updated_by,
    0,
    a.is_deleted
FROM activity a
WHERE a.id IN (SELECT DISTINCT q.activity_id FROM question q WHERE q.activity_id IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM exercise e WHERE e.code = 'EXC-LEGACY-' || a.id);

-- Step 2: Set exercise_id on activities that have questions and no exercise_id yet
UPDATE activity a
SET exercise_id = (
    SELECT e.id FROM exercise e
    WHERE e.code = 'EXC-LEGACY-' || a.id
)
WHERE a.exercise_id IS NULL
  AND a.id IN (SELECT DISTINCT q.activity_id FROM question q WHERE q.activity_id IS NOT NULL);
