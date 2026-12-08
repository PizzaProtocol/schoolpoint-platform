-- V222__add_target_role_to_invitations.sql
-- Add extended fields to invitations table with cross-field consistency constraints

-- =============================================================================
-- Step 1: Add new columns as NULLABLE
-- =============================================================================

ALTER TABLE invitations
    ADD COLUMN invitation_type VARCHAR(20),
    ADD COLUMN mode VARCHAR(20),
    ADD COLUMN target_role VARCHAR(20),
    ADD COLUMN max_uses INT,
    ADD COLUMN used_count INT,
    ADD COLUMN trial_duration_days INT;

-- =============================================================================
-- Step 2: Backfill only used_count (separate PO decision); all other new
-- columns keep NULL for existing records. Legacy column `type` is preserved.
-- =============================================================================

UPDATE invitations
SET used_count = 0
WHERE used_count IS NULL;

-- =============================================================================
-- Step 3: Apply NOT NULL and DEFAULT only for used_count
-- =============================================================================

ALTER TABLE invitations ALTER COLUMN used_count SET NOT NULL;
ALTER TABLE invitations ALTER COLUMN used_count SET DEFAULT 0;

-- =============================================================================
-- Step 4: Cross-field CHECK constraints (domain model consistency)
-- =============================================================================

-- 1) Trial duration consistency: TRIAL requires 1-90 days; REGISTRATION requires NULL
ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_trial_duration_consistency CHECK (
        invitation_type IS NULL
        OR (invitation_type = 'TRIAL' AND trial_duration_days IS NOT NULL AND trial_duration_days BETWEEN 1 AND 90)
        OR (invitation_type = 'REGISTRATION' AND trial_duration_days IS NULL)
    );

-- 2) Group max_uses consistency: GROUP requires max_uses > 0; PERSONAL has no max_uses restriction
ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_group_max_uses CHECK (
        mode IS NULL
        OR mode <> 'GROUP'
        OR (max_uses IS NOT NULL AND max_uses > 0)
    );

-- 3) Used count upper bounds: PERSONAL ≤ 1, GROUP ≤ max_uses
ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_used_count_limit CHECK (
        mode IS NULL
        OR (mode = 'PERSONAL' AND used_count <= 1)
        OR (mode = 'GROUP' AND (max_uses IS NULL OR used_count <= max_uses))
    );

-- =============================================================================
-- Basic CHECK constraints (single-field validation)
-- =============================================================================

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_used_count_nonneg CHECK (used_count >= 0);

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_max_uses_positive CHECK (max_uses IS NULL OR max_uses > 0);

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_trial_duration_range CHECK (
        trial_duration_days IS NULL OR (trial_duration_days >= 1 AND trial_duration_days <= 90)
    );

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_invitation_type CHECK (
        invitation_type IS NULL OR invitation_type IN ('TRIAL', 'REGISTRATION')
    );

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_mode CHECK (
        mode IS NULL OR mode IN ('PERSONAL', 'GROUP')
    );

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_target_role CHECK (
        target_role IS NULL OR target_role IN ('STUDENT', 'TEACHER')
    );

ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_status CHECK (
        status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED', 'CREATED', 'ACTIVE', 'EXHAUSTED')
    );

-- =============================================================================
-- Step 5: Indexes for common queries (ensure they exist)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_invitations_organization_id ON invitations(organization_id);
CREATE INDEX IF NOT EXISTS idx_invitations_status ON invitations(status);
CREATE INDEX IF NOT EXISTS idx_invitations_email_org_status ON invitations(email, organization_id, status);
CREATE INDEX IF NOT EXISTS idx_invitations_expires_at ON invitations(expires_at);
