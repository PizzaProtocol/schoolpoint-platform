-- =============================================================================
-- V75: Create education_system table
-- =============================================================================

CREATE TABLE education_system (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(50)  NOT NULL,
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_by      BIGINT       NOT NULL,
    updated_by      BIGINT       NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN      NOT NULL DEFAULT false,
    CONSTRAINT uk_education_system_code UNIQUE (code),
    CONSTRAINT chk_education_system_code_uppercase
        CHECK (code = UPPER(code))
);

CREATE INDEX idx_education_system_active ON education_system(is_active);
