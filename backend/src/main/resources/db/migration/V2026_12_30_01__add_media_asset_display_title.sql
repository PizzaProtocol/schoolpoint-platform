-- V2026_12_30_01: Optional user-visible title for lesson-owned media assets.
--
-- Imported audio (POST /api/v1/lessons/{lessonId}/assets/import-audio) is a
-- copy of an existing AUDIO asset owned by the lesson. The original filename
-- stays in original_name; display_title carries the optional title chosen in
-- the "Аудио урока" attach dialog. NULL means "fall back to original_name".

ALTER TABLE media_asset
    ADD COLUMN IF NOT EXISTS display_title VARCHAR(255);

-- Lesson "Аудио урока": set to TRUE when an AUDIO asset was explicitly attached
-- to the lesson. Such assets are considered referenced by the media GC even
-- before they are inserted into a lesson document AUDIO block.
ALTER TABLE media_asset
    ADD COLUMN IF NOT EXISTS lesson_audio_attached BOOLEAN NOT NULL DEFAULT FALSE;
