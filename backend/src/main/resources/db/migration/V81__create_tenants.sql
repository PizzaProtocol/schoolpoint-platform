-- =============================================================================
-- V81: Create tenants table
-- =============================================================================
-- Represents a client of the platform (ministry, school network, individual school).
-- Tenant is the unit of licensing, isolation, and administration.
-- =============================================================================

CREATE TABLE tenants (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(50)  NOT NULL,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    country_code    VARCHAR(3),
    timezone        VARCHAR(64),
    locale          VARCHAR(10),
    language        VARCHAR(10),
    status          VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',

    -- ContentBaseEntity audit fields
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_by      BIGINT       NOT NULL,
    updated_by      BIGINT       NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN      NOT NULL DEFAULT false,

    CONSTRAINT uk_tenants_code UNIQUE (code),
    CONSTRAINT chk_tenants_code_uppercase CHECK (code = UPPER(code)),
    CONSTRAINT chk_tenants_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'ARCHIVED'))
);

CREATE INDEX idx_tenants_status ON tenants(status);
CREATE INDEX idx_tenants_country_code ON tenants(country_code);
