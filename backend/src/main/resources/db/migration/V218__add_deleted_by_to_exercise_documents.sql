ALTER TABLE pdf_exercise_documents ADD COLUMN IF NOT EXISTS deleted_by BIGINT;
ALTER TABLE exercise_audio_documents ADD COLUMN IF NOT EXISTS deleted_by BIGINT;
