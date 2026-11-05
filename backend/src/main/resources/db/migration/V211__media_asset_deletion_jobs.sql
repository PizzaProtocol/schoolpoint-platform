-- =============================================================
-- Phase 2: Saga Control Model — media_asset_deletion_jobs
-- =============================================================

CREATE TABLE IF NOT EXISTS media_asset_deletion_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_asset_id BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    reason VARCHAR(64) NOT NULL,
    comment TEXT,
    initiated_by VARCHAR(128) NOT NULL,
    worker_node_id VARCHAR(128),
    locked_at TIMESTAMP WITH TIME ZONE,
    lease_expires_at TIMESTAMP WITH TIME ZONE,
    retry_count INT NOT NULL DEFAULT 0,
    max_retries INT NOT NULL DEFAULT 3,
    next_retry_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    error_details JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Partial unique constraint: only one active deletion job per media asset
CREATE UNIQUE INDEX IF NOT EXISTS uq_media_asset_active_deletion_job
    ON media_asset_deletion_jobs (media_asset_id)
    WHERE status IN ('PENDING', 'DEPENDENCIES_CLEANED', 'FILE_DELETED');

-- Polling index for workers (status + retry + lease expiration)
CREATE INDEX IF NOT EXISTS idx_deletion_jobs_polling
    ON media_asset_deletion_jobs (status, next_retry_at, lease_expires_at);

-- Index for rapid lookup by media asset (used by AdminMediaAssetDeletionService)
CREATE INDEX IF NOT EXISTS idx_deletion_jobs_media_asset_id
    ON media_asset_deletion_jobs (media_asset_id, status, created_at DESC);
