-- =============================================================
-- Phase 8: add missing metadata columns to media_asset_deletion_jobs
-- =============================================================

ALTER TABLE media_asset_deletion_jobs
    ADD COLUMN IF NOT EXISTS asset_type VARCHAR(64),
    ADD COLUMN IF NOT EXISTS storage_key VARCHAR(512),
    ADD COLUMN IF NOT EXISTS correlation_id VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_deletion_jobs_storage_key
    ON media_asset_deletion_jobs (storage_key);
