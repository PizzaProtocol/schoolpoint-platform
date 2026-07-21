-- =============================================================================
-- V55: Add permission metadata columns (schema only)
-- =============================================================================
-- Adds structural columns to the permissions table for self-documenting
-- permission catalog. No business data is modified in this migration.
--
-- Columns added:
--   deprecated                — marks obsolete permissions
--   replacement_permission_code — natural key of the replacement permission
--
-- This migration is pure DDL. All data population happens in V56.
-- =============================================================================

-- Add deprecated flag (nullable initially, NOT NULL enforced after data migration)
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS deprecated BOOLEAN DEFAULT FALSE;

-- Add replacement permission code (nullable — active permissions have no replacement)
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS replacement_permission_code VARCHAR(100);
