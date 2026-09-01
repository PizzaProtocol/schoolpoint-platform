-- V155: Finalize ownership migration.
-- 1. Add FK constraint question.exercise_id -> exercise.id
-- 2. Drop dead column exercise.content (JSONB, confirmed unused)

-- FK constraint (idempotent)
DO $$ BEGIN
    ALTER TABLE question
        ADD CONSTRAINT fk_question_exercise
        FOREIGN KEY (exercise_id) REFERENCES exercise(id);
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Drop dead code: exercise.content was never populated or read
ALTER TABLE exercise DROP COLUMN IF EXISTS content;
