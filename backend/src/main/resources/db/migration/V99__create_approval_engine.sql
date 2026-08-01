-- =============================================================
-- V99: CREATE APPROVAL ENGINE TABLES
-- =============================================================
-- ADR: Approval Workflow v2.1 (MVP)
--
-- Creates the core approval engine tables following the Strangler
-- Fig migration pattern. The existing CMF module is deprecated and
-- will be replaced incrementally.
-- =============================================================

-- =============================================================
-- 1. APPROVAL_REQUEST
-- =============================================================
CREATE TABLE approval_request (
    id              BIGSERIAL PRIMARY KEY,
    resource_type   VARCHAR(100) NOT NULL,
    operation       VARCHAR(20) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    title           VARCHAR(200) NOT NULL,
    description     TEXT,
    payload         JSONB,
    target_resource_id BIGINT,
    assigned_to     BIGINT,
    approved_by     BIGINT,
    approved_at     TIMESTAMP,
    implemented_at  TIMESTAMP,
    cancelled_at    TIMESTAMP,
    cancelled_by    BIGINT,
    execution_attempts INT NOT NULL DEFAULT 0,
    last_error      TEXT,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    version         BIGINT NOT NULL DEFAULT 0,
    created_by      BIGINT NOT NULL,
    updated_by      BIGINT NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN NOT NULL DEFAULT false
);

-- Allow only one active DRAFT/NEW request per resource+operation
CREATE UNIQUE INDEX IF NOT EXISTS uq_approval_request_active
    ON approval_request (resource_type, target_resource_id, operation)
    WHERE status IN ('DRAFT', 'NEW') AND is_deleted = false;

COMMENT ON TABLE approval_request IS 'Core approval request entity — single unified mechanism for all approval workflows';

-- =============================================================
-- 2. APPROVAL_HISTORY
-- =============================================================
CREATE TABLE approval_history (
    id              BIGSERIAL PRIMARY KEY,
    request_id      BIGINT NOT NULL,
    event           VARCHAR(30) NOT NULL,
    old_status      VARCHAR(20),
    new_status      VARCHAR(20),
    performed_by    BIGINT NOT NULL,
    comment         TEXT,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ah_request FOREIGN KEY (request_id) REFERENCES approval_request(id)
);

CREATE INDEX IF NOT EXISTS idx_ah_request_id ON approval_history (request_id);

COMMENT ON TABLE approval_history IS 'Event-sourced audit log for each approval request lifecycle';
