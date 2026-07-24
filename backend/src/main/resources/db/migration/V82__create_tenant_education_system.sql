-- =============================================================================
-- V82: Create tenant_education_system table
-- =============================================================================
-- Links a tenant to education systems they are allowed to use.
-- A school within a tenant picks its education system from this set.
-- =============================================================================

CREATE TABLE tenant_education_system (
    id                  BIGSERIAL PRIMARY KEY,
    tenant_id           BIGINT       NOT NULL,
    education_system_id BIGINT       NOT NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    activated_at        TIMESTAMP,
    activated_by        BIGINT,

    -- ContentBaseEntity audit fields
    created_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    version             BIGINT       NOT NULL DEFAULT 0,
    created_by          BIGINT       NOT NULL,
    updated_by          BIGINT       NOT NULL,
    deleted_at          TIMESTAMP,
    is_deleted          BOOLEAN      NOT NULL DEFAULT false,

    CONSTRAINT uk_tenant_edu_system UNIQUE (tenant_id, education_system_id),
    CONSTRAINT fk_tes_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
    CONSTRAINT fk_tes_education_system FOREIGN KEY (education_system_id) REFERENCES education_system(id) ON DELETE RESTRICT,
    CONSTRAINT chk_tes_status CHECK (status IN ('ACTIVE', 'SUSPENDED'))
);

CREATE INDEX idx_tes_tenant ON tenant_education_system(tenant_id);
CREATE INDEX idx_tes_education_system ON tenant_education_system(education_system_id);
