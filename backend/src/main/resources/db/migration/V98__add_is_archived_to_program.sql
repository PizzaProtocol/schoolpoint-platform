-- =============================================================
-- V98: ADD IS_ARCHIVED TO PROGRAM
-- =============================================================
-- ADR: Program Lifecycle — Option B (Business Archive)
--
-- Adds is_archived column to program table as a business state
-- indicator, separate from isDeleted (technical soft delete).
--
-- is_archived = true  → Program is archived (completed lifecycle)
-- is_archived = false → Program is active (default)
-- isDeleted    = true → Program is soft-deleted (technical removal)
--
-- These flags are independent: an archived Program can be deleted,
-- and a deleted Program may or may not have been archived.
-- =============================================================

ALTER TABLE program
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN program.is_archived IS 'Business archive flag: true = program lifecycle completed';
