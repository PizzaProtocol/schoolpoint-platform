-- Phase 8 / 5 correction: completed_at was missing from media_asset_deletion_jobs
-- V211 created table without it; entity MediaAssetDeletionJobEntity expects it (nullable until COMPLETED).
ALTER TABLE media_asset_deletion_jobs
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
