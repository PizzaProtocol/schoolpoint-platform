-- =============================================================================
-- V85: Add tenant_id to users
-- =============================================================================
-- Every user now belongs to a tenant.
-- tenant_id is nullable initially for existing users; backfilled in V87.
-- =============================================================================

ALTER TABLE users
    ADD COLUMN tenant_id BIGINT,
    ADD CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT;

CREATE INDEX idx_users_tenant ON users(tenant_id);
