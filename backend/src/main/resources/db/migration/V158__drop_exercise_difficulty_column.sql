-- Drop the deprecated difficulty column from exercise table.
-- Difficulty is now derived from QuestionVersionEntity.difficultyLevel (source of truth).
ALTER TABLE exercise DROP COLUMN difficulty;
