-- =============================================================================
-- V15: Add permissions.assignable column
-- =============================================================================
-- Per the simplified RBAC model:
--   * `assignable = true`  — permission may be granted to non-SYSTEM_ADMIN roles
--                            via the role-permissions management API.
--   * `assignable = false` — permission is internal (auto-derived workspace flag
--                            or system-only) and must not be exposed as
--                            assignable in the UI.
--
-- This migration is idempotent and safe to re-run on a fresh database.
-- It does NOT touch the `permissions` table data other than adding the
-- column and updating well-known non-assignable permissions.
-- =============================================================================

ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS assignable BOOLEAN NOT NULL DEFAULT true;

-- Workspace permissions are auto-derived feature flags; never assignable.
UPDATE permissions SET assignable = false
WHERE code IN (
    'SYSTEM_WORKSPACE',
    'ADMIN_WORKSPACE',
    'CONTENT_WORKSPACE',
    'TEACHER_WORKSPACE',
    'STUDENT_WORKSPACE',
    'PARENT_WORKSPACE'
);
