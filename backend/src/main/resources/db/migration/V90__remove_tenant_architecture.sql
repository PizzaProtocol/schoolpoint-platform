-- =============================================================================
-- V90: Remove tenant architecture
-- =============================================================================
-- Removes all tenant-related tables, columns, and constraints as part of
-- the migration from multi-tenant architecture to platform architecture.
-- =============================================================================

-- 1. Drop tenant_education_system table
DROP TABLE IF EXISTS tenant_education_system CASCADE;

-- 2. Drop tenants table
DROP TABLE IF EXISTS tenants CASCADE;

-- 3. Remove tenant_id from organizations
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS fk_org_tenant;
DROP INDEX IF EXISTS idx_organizations_tenant;
ALTER TABLE organizations DROP COLUMN IF EXISTS tenant_id;

-- 4. Remove tenant_id from users
ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_tenant;
DROP INDEX IF EXISTS idx_users_tenant;
ALTER TABLE users DROP COLUMN IF EXISTS tenant_id;

-- 5. Remove tenant-related index from schools
DROP INDEX IF EXISTS idx_schools_organization_tenant;
