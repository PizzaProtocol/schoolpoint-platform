-- V156: Enforce NOT NULL on question.exercise_id
-- All existing questions have been backfilled in V154.
-- New questions require exerciseId (CreateQuestionRequest now mandates it).

ALTER TABLE question ALTER COLUMN exercise_id SET NOT NULL;
