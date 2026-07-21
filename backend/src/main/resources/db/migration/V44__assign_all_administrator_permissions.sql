-- =============================================================================
-- V44: Assign all ADMINISTRATOR permissions comprehensively
-- =============================================================================
-- PROBLEM
--   ADMINISTRATOR role had missing role_permissions entries because:
--     1. V33 assigned only a minimal subset (10 permissions)
--     2. V37-V39 introduced screens + new permissions but did not assign
--        them to ADMINISTRATOR
--     3. V43 partially fixed only SUBJECT_VIEW + GRADE_LEVEL_VIEW,
--        leaving ~20+ permissions still unassigned
--     4. If V33 never ran on a given database (Flyway baseline/repair),
--        ADMINISTRATOR had ZERO business permissions
--
-- SOLUTION
--   This migration replaces all prior partial assignments (V33, V43)
--   with a single, comprehensive, idempotent assignment of ALL
--   permissions required by the ADMINISTRATOR role.
--
-- ARCHITECTURAL COMPLIANCE
--   ✓ role-matrix.md: ADMINISTRATOR = USERS + SECURITY + AUDIT +
--     SETTINGS + DASHBOARD + ORGANIZATION + ACCESS_RECOVERY
--   ✓ Code-based lookups (no magic IDs)
--   ✓ Full idempotence via NOT EXISTS
--   ✓ DEPRECATED permissions are NOT assigned (per role-matrix rule #4)
--   ✓ Workspace permission is DERIVED (WorkspacePermissionResolver),
--     not stored in role_permissions — ADMIN_WORKSPACE not included
-- =============================================================================

WITH admin_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT ar.id, p.id
FROM admin_role ar
CROSS JOIN permissions p
WHERE p.code IN (

    -- =========================================================================
    -- DASHBOARD — screen entry (V33 covers this, included for self-containment)
    -- =========================================================================
    'DASHBOARD_VIEW',

    -- =========================================================================
    -- USERS — full CRUD + lifecycle (V33 covered only USER_VIEW + USER_CREATE)
    -- =========================================================================
    'USER_VIEW',
    'USER_CREATE',
    'USER_EDIT',
    'USER_DELETE',
    'USER_ACTIVATE',
    'USER_DEACTIVATE',
    'USER_RESET_PASSWORD',
    'USER_FORCE_LOGOUT',
    'USER_VERIFY_EMAIL',

    -- =========================================================================
    -- ROLES & PERMISSIONS — SECURITY domain (V33 covers this)
    -- =========================================================================
    'ROLE_VIEW',
    'ROLE_ASSIGN',
    'ROLE_PERMISSION_ASSIGN',
    'PERMISSION_VIEW',

    -- =========================================================================
    -- AUDIT — screen entry (was NEVER assigned before)
    -- =========================================================================
    'AUDIT_VIEW',

    -- =========================================================================
    -- SETTINGS — screen entry + edit (V33 covered only VIEW + MANAGE)
    -- =========================================================================
    'SETTINGS_VIEW',
    'SETTINGS_EDIT',
    'SETTINGS_MANAGE',

    -- =========================================================================
    -- DICTIONARIES — reference data management
    -- V33 covered: SUBJECT_MANAGE, GRADE_LEVEL_MANAGE
    -- V43 covered: SUBJECT_VIEW, GRADE_LEVEL_VIEW
    -- =========================================================================
    'SUBJECT_VIEW',
    'SUBJECT_MANAGE',
    'SUBJECT_TYPE_MANAGE',
    'TAG_MANAGE',
    'GRADE_SCALE_MANAGE',
    'GRADE_VALUE_MANAGE',
    'GRADE_RULE_MANAGE',
    'GRADE_LEVEL_VIEW',
    'GRADE_LEVEL_MANAGE',
    'CLASS_TEMPLATE_MANAGE',
    'CLASS_LETTER_MANAGE',

    -- =========================================================================
    -- SCHOOL REFERENCE — screen entry (was NEVER assigned before)
    -- =========================================================================
    'SCHOOL_VIEW',

    -- =========================================================================
    -- SCHOOL CLASS — CRUD for admin class management (was NEVER assigned)
    -- =========================================================================
    'SCHOOL_CLASS_VIEW',
    'SCHOOL_CLASS_CREATE',
    'SCHOOL_CLASS_EDIT',
    'SCHOOL_CLASS_DELETE',

    -- =========================================================================
    -- CURRICULUM & PROGRAMS — admin curriculum management (was NEVER assigned)
    -- =========================================================================
    'CURRICULUM_VIEW',
    'PROGRAM_VIEW',

    -- =========================================================================
    -- ORGANIZATION — read-only view for admin context (was NEVER assigned)
    -- =========================================================================
    'ORGANIZATION_VIEW',
    'MEMBERSHIP_VIEW',
    'INVITATION_VIEW',

    -- =========================================================================
    -- ACCESS RECOVERY — replacement for deprecated ACCESS_RECOVERY_MANAGE
    -- (was NEVER assigned; uses active replacements per role-matrix rule #4)
    -- =========================================================================
    'ACCESS_RECOVERY_VIEW',
    'ACCESS_RECOVERY_RESET_PASSWORD'

)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = ar.id
      AND rp.permission_id = p.id
);
