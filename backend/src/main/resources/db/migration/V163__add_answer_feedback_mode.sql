-- Add answer_feedback_mode column to question_version.
-- Controls who and when sees the evaluation result for INPUT/FILL_GAPS questions.
-- IMMEDIATE is the default: preserves existing behavior for all questions.

ALTER TABLE question_version
ADD COLUMN answer_feedback_mode VARCHAR(30) NOT NULL DEFAULT 'IMMEDIATE';
