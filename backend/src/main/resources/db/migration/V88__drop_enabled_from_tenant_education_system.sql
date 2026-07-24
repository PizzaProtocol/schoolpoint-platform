-- =============================================================================
-- V88: Drop enabled column from tenant_education_system
-- =============================================================================
-- The enabled boolean is redundant now that TenantEducationSystemStatus
-- serves as the single source of truth for the link state.
-- =============================================================================

DROP INDEX IF EXISTS idx_tes_enabled;

ALTER TABLE tenant_education_system DROP COLUMN IF EXISTS enabled;
