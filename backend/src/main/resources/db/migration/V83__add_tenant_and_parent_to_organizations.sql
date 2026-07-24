-- =============================================================================
-- V83: Add tenant_id and parent_id to organizations
-- =============================================================================
-- Every organization now belongs to a tenant.
-- parent_id enables hierarchical org structure (ministry → region → municipality).
-- =============================================================================

ALTER TABLE organizations
    ADD COLUMN tenant_id BIGINT,
    ADD COLUMN parent_id UUID,
    ADD CONSTRAINT fk_org_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_org_parent FOREIGN KEY (parent_id) REFERENCES organizations(id) ON DELETE SET NULL;

CREATE INDEX idx_organizations_tenant ON organizations(tenant_id);
CREATE INDEX idx_organizations_parent ON organizations(parent_id);
