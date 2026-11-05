ALTER TABLE pdf_exercise_documents ADD COLUMN deletion_reason VARCHAR(64);
ALTER TABLE pdf_exercise_documents ADD COLUMN deletion_explanation TEXT;
ALTER TABLE exercise_audio_documents ADD COLUMN deletion_reason VARCHAR(64);
ALTER TABLE exercise_audio_documents ADD COLUMN deletion_explanation TEXT;
