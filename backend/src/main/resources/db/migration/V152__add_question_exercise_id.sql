-- V152: Add exercise_id to question table (nullable transitional column).
-- Phase 0.5 migration: ownership migration from Activity to Exercise.
-- The column is nullable until V154 backfills all rows.

ALTER TABLE question ADD COLUMN IF NOT EXISTS exercise_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_question_exercise ON question(exercise_id) WHERE is_deleted = FALSE;
