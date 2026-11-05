-- =============================================================
-- Phase 3.1 / 3.2: Exercise dependency cleanup — nullable media_asset
-- =============================================================

ALTER TABLE pdf_exercise_documents ALTER COLUMN media_asset_id DROP NOT NULL;
ALTER TABLE exercise_audio_documents ALTER COLUMN media_asset_id DROP NOT NULL;

ALTER TABLE pdf_exercise_documents ADD COLUMN IF NOT EXISTS binary_available BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE exercise_audio_documents ADD COLUMN IF NOT EXISTS binary_available BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_pdf_exercise_media_asset_id ON pdf_exercise_documents (media_asset_id);
CREATE INDEX IF NOT EXISTS idx_audio_exercise_media_asset_id ON exercise_audio_documents (media_asset_id);
