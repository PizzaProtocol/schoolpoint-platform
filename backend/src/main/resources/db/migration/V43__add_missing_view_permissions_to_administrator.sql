-- =============================================================================
-- V43: Add missing VIEW permissions to ADMINISTRATOR role
-- =============================================================================
-- V33 (created before V39) assigned ADMINISTRATOR the MANAGE permissions
-- (SUBJECT_MANAGE, GRADE_LEVEL_MANAGE) but not the corresponding VIEW
-- permissions (SUBJECT_VIEW, GRADE_LEVEL_VIEW).
--
-- The project does not implement permission inheritance (MANAGE → VIEW).
-- ScreenPermissionFilter checks only the exact required permission.
-- PermissionService.resolveEffectivePermissions() returns only the
-- permissions explicitly assigned in role_permissions.
--
-- Therefore ADMINISTRATOR must have both:
--   VIEW  — to open the screen (checked by ScreenPermissionFilter)
--   MANAGE — to perform write operations (checked by @PreAuthorize)
--
-- Screens affected:
--   REFERENCE_SUBJECTS → SUBJECT_VIEW → opens Subjects dictionary
--   REFERENCE_GRADES   → GRADE_LEVEL_VIEW → opens Grade Levels dictionary
--
-- SCHOOL_VIEW (REFERENCE_SCHOOLS) is intentionally NOT added:
--   SchoolController does not exist. SCHOOL is an incomplete module.
-- =============================================================================

WITH admin_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT ar.id, p.id
FROM admin_role ar
CROSS JOIN permissions p
WHERE p.code IN (
    'SUBJECT_VIEW',
    'GRADE_LEVEL_VIEW'
)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = ar.id
      AND rp.permission_id = p.id
);
