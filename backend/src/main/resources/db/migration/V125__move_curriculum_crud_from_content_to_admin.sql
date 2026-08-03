-- =============================================================================
-- V125: Move Curriculum CRUD from CONTENT_MANAGER to ADMINISTRATOR
-- =============================================================================
-- Bounded context split (ADR-009): Platform Administration owns the academic
-- structure, Content Studio owns only educational content.
--
-- Curriculum plans are academic structure, so their lifecycle (create/edit/
-- publish/archive/restore) belongs to ADMINISTRATOR, not CONTENT_MANAGER.
-- CONTENT_MANAGER keeps the VIEW permissions required by the Academic Context
-- panel and content creation (PROGRAM_VIEW, CURRICULUM_VIEW,
-- CURRICULUM_GRADE_SUBJECT_VIEW).
--
-- CHANGES
--   1. Seed the missing PROGRAM_RESTORE permission (referenced by
--      PermissionCode.java and ProgramController, but absent from the
--      permissions table since V12)
--   2. Revoke CURRICULUM_* CRUD from CONTENT_MANAGER
--   3. Grant ADMINISTRATOR full academic-structure ownership:
--      CURRICULUM_* CRUD, CURRICULUM_GRADE_SUBJECT_* write set and the
--      complete program lifecycle (CREATE/EDIT/DELETE/ACTIVATE/DEACTIVATE/
--      RESTORE). V44 only ever assigned PROGRAM_VIEW, so admin program
--      management is completed here (bounded contexts, ADR-009: Platform
--      Administration owns programs and curriculum structure).
--
-- Design:
--   * Idempotent (DELETE on exact match / INSERT with NOT EXISTS)
--   * Code-based lookups (no magic IDs)
-- =============================================================================

-- 1. Seed missing PROGRAM_RESTORE permission (idempotent)
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
SELECT 'PROGRAM_RESTORE', 'Restore Program', 'Restore deleted programs', 'Restore deleted programs', 'CURRICULUM', 'CURRICULUM'::permission_domain, true, true, NOW(), NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM permissions WHERE code = 'PROGRAM_RESTORE'
);

-- 2. Revoke CURRICULUM_* CRUD from CONTENT_MANAGER
DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE code = 'CONTENT_MANAGER')
  AND permission_id IN (
      SELECT id FROM permissions
      WHERE code IN (
          'CURRICULUM_CREATE',
          'CURRICULUM_EDIT',
          'CURRICULUM_PUBLISH',
          'CURRICULUM_ARCHIVE',
          'CURRICULUM_RESTORE'
      )
  );

-- 3. Grant CURRICULUM_* CRUD + program lifecycle to ADMINISTRATOR
WITH administrator_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT ar.id, p.id
FROM administrator_role ar
CROSS JOIN permissions p
WHERE p.code IN (
    'CURRICULUM_CREATE',
    'CURRICULUM_EDIT',
    'CURRICULUM_PUBLISH',
    'CURRICULUM_ARCHIVE',
    'CURRICULUM_RESTORE',
    'CURRICULUM_GRADE_SUBJECT_CREATE',
    'CURRICULUM_GRADE_SUBJECT_EDIT',
    'CURRICULUM_GRADE_SUBJECT_DELETE',
    'CURRICULUM_GRADE_SUBJECT_ACTIVATE',
    'CURRICULUM_GRADE_SUBJECT_DEACTIVATE',
    'PROGRAM_CREATE',
    'PROGRAM_EDIT',
    'PROGRAM_DELETE',
    'PROGRAM_ACTIVATE',
    'PROGRAM_DEACTIVATE',
    'PROGRAM_RESTORE'
)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = ar.id
      AND rp.permission_id = p.id
);
