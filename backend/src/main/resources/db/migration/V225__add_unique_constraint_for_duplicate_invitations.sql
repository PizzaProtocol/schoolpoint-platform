-- =============================================================================
-- V225: Add unique constraint to prevent duplicate active invitations
-- =============================================================================
-- The current index idx_invitations_email_org_status is non-unique.
-- This migration adds a partial unique index that prevents duplicate
-- active invitations (CREATED, ACTIVE, PENDING) for the same email and organization.
-- 
-- GROUP invitations without email are allowed to have duplicates (email IS NULL).
-- =============================================================================

-- Add partial unique index for duplicate prevention
-- Only applies to invitations with non-null email
-- Only covers active statuses: CREATED, ACTIVE, PENDING (legacy)
CREATE UNIQUE INDEX IF NOT EXISTS uq_invitations_email_org_active
    ON invitations (email, organization_id)
    WHERE email IS NOT NULL
      AND status IN ('CREATED', 'ACTIVE', 'PENDING');

-- The existing non-unique index idx_invitations_email_org_status is kept
-- for query performance on all statuses, but the unique index above
-- provides the actual duplicate prevention guarantee at the database level.
