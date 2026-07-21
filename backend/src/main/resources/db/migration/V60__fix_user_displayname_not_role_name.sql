-- =============================================================================
-- V60: Fix user display_name — must never contain a role name
-- =============================================================================
-- Problem: Admin bootstrap configuration (app.admin.display-name) was set to a
-- role name instead of a real person name in some deployments. Every admin
-- created by bootstrap inherited that value as display_name.
--
-- As of the application fix, new accounts no longer receive role-name display
-- names. This migration cleans up historical data only.
--
-- Detection:
--   bootstrap_account = true is the only objective provenance marker for
--   accounts created through the bootstrap path. The comparison list contains
--   the known invalid values produced by the previous bootstrap implementation.
--
-- Risk of false positives:
--   Negligible — bootstrap accounts are created automatically and were affected
--   by the bootstrap defect. No legitimate user-created display name would be
--   matched.
-- =============================================================================

ALTER TABLE users ALTER COLUMN display_name DROP NOT NULL;

UPDATE users
SET display_name = NULL
WHERE bootstrap_account
  AND display_name IS NOT NULL
  AND LOWER(display_name) IN (
    'system administrator',
    'administrator',
    'content manager',
    'teacher',
    'student',
    'parent',
    'admin'
  );
