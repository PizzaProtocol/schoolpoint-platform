-- =============================================================
-- Phase 8 / 6: Align partial unique index with application state model
-- =============================================================
-- The application considers PENDING, DEPENDENCIES_CLEANED, FILE_DELETED,
-- BLOCKED and FAILED as active states that prevent a new deletion job
-- for the same media asset. The original V211 index only covered the
-- first three. This migration updates the constraint to match.

DROP INDEX IF EXISTS uq_media_asset_active_deletion_job;

CREATE UNIQUE INDEX uq_media_asset_active_deletion_job
    ON media_asset_deletion_jobs (media_asset_id)
    WHERE status IN (
        'PENDING',
        'DEPENDENCIES_CLEANED',
        'FILE_DELETED',
        'BLOCKED',
        'FAILED'
    );
