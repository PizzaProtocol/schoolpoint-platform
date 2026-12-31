-- V2026_12_31_01: Source reference for lesson-owned imported audio assets.
--
-- POST /api/v1/lessons/{lessonId}/assets/import-audio copies an existing
-- AUDIO asset into a lesson-owned MediaAsset. Storing the origin lets repeated
-- imports of the same source resolve to the existing lesson copy instead of
-- creating another duplicate row (together with the sha256 match fallback for
-- copies created before this migration).

ALTER TABLE media_asset
    ADD COLUMN IF NOT EXISTS source_asset_id BIGINT;

ALTER TABLE media_asset
    ADD COLUMN IF NOT EXISTS source_storage_key VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_media_asset_lesson_source_storage
    ON media_asset (lesson_id, source_storage_key);

CREATE INDEX IF NOT EXISTS idx_media_asset_lesson_sha256
    ON media_asset (lesson_id, sha256);
