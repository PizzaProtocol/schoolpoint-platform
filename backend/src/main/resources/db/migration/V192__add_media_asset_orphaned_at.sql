-- =============================================================================
-- V192: MediaAsset orphaned_at — GC grace-period marker (Phase 5.4)
-- =============================================================================
-- Adds a dedicated lifecycle signal for the reference-aware garbage collector:
--   orphaned_at = NULL  -> asset is not in GC grace state;
--   orphaned_at != NULL -> asset was observed without references at that time.
--
-- Semantics (deliberately NOT is_deleted):
--   - is_deleted = true keeps meaning lifecycle deletion / inactive asset;
--   - orphaned_at is only a candidate marker; the row stays fully active
--     (readable, streamable, linkable) while marked.
-- No backfill: existing rows read as not-in-grace (lazy default, same as V191).
-- =============================================================================

ALTER TABLE media_asset
    ADD COLUMN orphaned_at TIMESTAMP NULL;

-- GC candidate lookup: active assets by grace marker.
CREATE INDEX idx_media_asset_orphaned
    ON media_asset (orphaned_at)
    WHERE is_deleted = FALSE;
