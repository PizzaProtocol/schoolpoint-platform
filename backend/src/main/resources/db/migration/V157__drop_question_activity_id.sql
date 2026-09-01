-- V157: Drop activity_id from question
-- activity_id is no longer used for question ownership.
-- Exercise is the canonical owner; activity_id was kept for legacy compatibility.

-- Drop FK constraint first (if exists)
ALTER TABLE question DROP CONSTRAINT IF EXISTS fk_question_activity;

-- Drop the column
ALTER TABLE question DROP COLUMN IF EXISTS activity_id;
