-- =============================================================================
-- V224: Fix invitation old column constraints
-- =============================================================================
-- V222 added constraints on old column names (mode, max_uses, used_count, type)
-- V2024_12_03_01 introduced new column names (invitation_mode, max_usages, current_usages, invitation_type)
-- but didn't drop the old constraints. This migration cleans them up.
-- =============================================================================

-- Drop old constraints from V222 that reference old column names
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_mode;
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_group_max_uses;
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_used_count_limit;
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_max_uses_positive;
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_used_count_nonneg;

-- Drop old columns that are no longer used by the entity (if they exist)
-- V2024_12_03_01 renamed 'type' to 'legacy_type' but didn't drop it
-- The entity uses 'invitation_type', 'invitation_mode', 'max_usages', 'current_usages'
ALTER TABLE invitations DROP COLUMN IF EXISTS mode;
ALTER TABLE invitations DROP COLUMN IF EXISTS max_uses;
ALTER TABLE invitations DROP COLUMN IF EXISTS used_count;
ALTER TABLE invitations DROP COLUMN IF EXISTS legacy_type;

-- Add missing CHECK constraints on new columns (if not already present)
-- These align with the domain model validation

-- invitation_type must be TRIAL or REGISTRATION
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitation_type;
ALTER TABLE invitations ADD CONSTRAINT chk_invitation_type CHECK (invitation_type IN ('TRIAL', 'REGISTRATION'));

-- invitation_mode must be PERSONAL or GROUP
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitation_mode;
ALTER TABLE invitations ADD CONSTRAINT chk_invitation_mode CHECK (invitation_mode IN ('PERSONAL', 'GROUP'));

-- target_role must be one of the valid roles
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_target_role;
ALTER TABLE invitations ADD CONSTRAINT chk_target_role CHECK (target_role IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN'));

-- status must be one of the valid statuses
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitation_status;
ALTER TABLE invitations ADD CONSTRAINT chk_invitation_status CHECK (status IN ('CREATED', 'ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED', 'PENDING', 'ACCEPTED', 'DECLINED'));

-- trial_duration_days: required for TRIAL (1-90), must be NULL for REGISTRATION
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_trial_duration_consistency;
ALTER TABLE invitations ADD CONSTRAINT chk_trial_duration_consistency CHECK (
    (invitation_type = 'TRIAL' AND trial_duration_days IS NOT NULL AND trial_duration_days BETWEEN 1 AND 90)
    OR (invitation_type = 'REGISTRATION' AND trial_duration_days IS NULL)
);

-- max_usages: required for GROUP (>=1), must be NULL for PERSONAL
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_max_usages_mode_consistency;
ALTER TABLE invitations ADD CONSTRAINT chk_max_usages_mode_consistency CHECK (
    (invitation_mode = 'GROUP' AND max_usages IS NOT NULL AND max_usages >= 1)
    OR (invitation_mode = 'PERSONAL' AND max_usages IS NULL)
);

-- current_usages >= 0
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_current_usages_nonneg;
ALTER TABLE invitations ADD CONSTRAINT chk_current_usages_nonneg CHECK (current_usages >= 0);

-- current_usages <= max_usages for GROUP
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_current_usages_not_exceed_max;
ALTER TABLE invitations ADD CONSTRAINT chk_current_usages_not_exceed_max CHECK (
    (invitation_mode = 'PERSONAL')
    OR (invitation_mode = 'GROUP' AND max_usages IS NULL)
    OR (current_usages <= max_usages)
);

-- Ensure current_usages is NOT NULL with default 0 (should already be from V2024_12_03_01)
ALTER TABLE invitations ALTER COLUMN current_usages SET NOT NULL;
ALTER TABLE invitations ALTER COLUMN current_usages SET DEFAULT 0;

-- Ensure target_role is NOT NULL (should already be from V2024_12_03_01)
ALTER TABLE invitations ALTER COLUMN target_role SET NOT NULL;

-- Ensure invitation_type is NOT NULL (should already be from V2024_12_03_01)
ALTER TABLE invitations ALTER COLUMN invitation_type SET NOT NULL;

-- Ensure invitation_mode is NOT NULL (should already be from V2024_12_03_01)
ALTER TABLE invitations ALTER COLUMN invitation_mode SET NOT NULL;

-- Add index for finding expired invitations efficiently
CREATE INDEX IF NOT EXISTS idx_invitations_status_expires_at ON invitations (status, expires_at);

-- Add index for duplicate email check (email, organization_id, status)
CREATE INDEX IF NOT EXISTS idx_invitations_email_org_status ON invitations (email, organization_id, status);
