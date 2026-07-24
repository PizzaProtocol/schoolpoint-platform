-- =============================================================================
-- V84: Create schools table
-- =============================================================================
-- School is the aggregate root for all educational activity.
-- Each school belongs to an Organization (which belongs to a Tenant)
-- and must have a mandatory Education System.
-- =============================================================================

CREATE TABLE schools (
    id                  BIGSERIAL PRIMARY KEY,
    organization_id     UUID         NOT NULL,
    education_system_id BIGINT       NOT NULL,
    name                VARCHAR(200) NOT NULL,
    code                VARCHAR(50),
    address             TEXT,
    phone               VARCHAR(50),
    email               VARCHAR(255),
    timezone            VARCHAR(64),
    locale              VARCHAR(10),
    status              VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',

    -- ContentBaseEntity audit fields
    created_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP    NOT NULL DEFAULT NOW(),
    version             BIGINT       NOT NULL DEFAULT 0,
    created_by          BIGINT       NOT NULL,
    updated_by          BIGINT       NOT NULL,
    deleted_at          TIMESTAMP,
    is_deleted          BOOLEAN      NOT NULL DEFAULT false,

    CONSTRAINT fk_school_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
    CONSTRAINT fk_school_education_system FOREIGN KEY (education_system_id) REFERENCES education_system(id) ON DELETE RESTRICT,
    CONSTRAINT chk_school_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'))
);

CREATE INDEX idx_schools_organization ON schools(organization_id);
CREATE INDEX idx_schools_education_system ON schools(education_system_id);
CREATE INDEX idx_schools_organization_tenant ON schools(organization_id, education_system_id);
