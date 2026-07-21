-- =============================================================================
-- Flyway Migration
-- Version: V2026.07.09
-- Description: Grant ADMINISTRATOR role the minimal set of permissions
--              required to access the Platform Admin workspace.
--
-- Architecture note:
--   This migration uses role.code and permission.code instead of surrogate
--   IDs (role_id, permission_id) for readability and idempotency.  Every
--   statement is guarded by WHERE NOT EXISTS, so re-running this migration
--   is safe.
--
-- Derived from frontend analysis of PlatformAdminRoutes.tsx.
-- See docs/migrations/README.md for the full Route → Permission table.
-- =============================================================================

-- ── DASHBOARD_VIEW — index route /admin ──────────────────────────────────────
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'DASHBOARD_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'DASHBOARD_VIEW'
);

-- ── USER_MANAGE — /admin/users, /admin/users/:id, /admin/staff, /admin/staff/:id
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'USER_MANAGE'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'USER_MANAGE'
);

-- ── ROLE_VIEW — /admin/roles
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'ROLE_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'ROLE_VIEW'
);

-- ── ROLE_ASSIGN — /admin/roles/permissions
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'ROLE_ASSIGN'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'ROLE_ASSIGN'
);

-- ── AUDIT_READ — /admin/audit
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'AUDIT_READ'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'AUDIT_READ'
);

-- ── ACCESS_RECOVERY_MANAGE — /admin/access-recovery
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'ACCESS_RECOVERY_MANAGE'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'ACCESS_RECOVERY_MANAGE'
);

-- ── SUBJECTS_VIEW — /admin/reference/subjects
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'SUBJECTS_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'SUBJECTS_VIEW'
);

-- ── SUBJECT_TYPES_VIEW — /admin/reference/subject-types
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'SUBJECT_TYPES_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'SUBJECT_TYPES_VIEW'
);

-- ── CURRICULUM_VIEW — /admin/reference/curriculum
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'CURRICULUM_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'CURRICULUM_VIEW'
);

-- ── PROGRAM_VIEW — /admin/reference/programs
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'PROGRAM_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'PROGRAM_VIEW'
);

-- ── CLASS_VIEW — /admin/reference/classes
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'CLASS_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'CLASS_VIEW'
);

-- ── SETTINGS_VIEW — /admin/settings and all sub-routes
INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMINISTRATOR', 'SETTINGS_VIEW'
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_code = 'ADMINISTRATOR' AND permission_code = 'SETTINGS_VIEW'
);
