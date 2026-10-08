-- V189: AUDIO asset type for reusable audio streaming (Phase 2).
--
-- Context: V141 created media_asset with asset_type VARCHAR(20) and NO
-- DB-level type constraint (Java enum AssetType is the source of truth);
-- V178 made lesson_id nullable for reusable assets (exercise PDFs).
-- This migration does NOT modify any historical migration.
--
-- Change: lock the closed asset-type set at the DB level, including the
-- new AUDIO value. Safe for existing data: the application allowlist
-- (FileTypePolicy) only ever persisted IMAGE / FILE / VIDEO.

ALTER TABLE media_asset
    ADD CONSTRAINT chk_media_asset_asset_type
    CHECK (asset_type IN ('IMAGE', 'FILE', 'VIDEO', 'AUDIO'));
