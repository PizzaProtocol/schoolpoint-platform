-- =============================================================================
-- V124: Grant remaining reference VIEW permissions to CONTENT_MANAGER
-- =============================================================================
-- The Program structure editor (Program → Structure) loads the reference
-- dictionaries directly to build its add-grade / add-subject pickers:
--   GET /api/v1/grade-levels  -> requires GRADE_LEVEL_VIEW
--   GET /api/v1/subjects      -> requires SUBJECT_VIEW
--
-- V104 granted CONTENT_MANAGER the reference VIEW permissions needed by the
-- academic context cascade (EDUCATION_SYSTEM_VIEW, PROGRAM_VIEW,
-- CURRICULUM_GRADE_SUBJECT_VIEW) but omitted GRADE_LEVEL_VIEW and
-- SUBJECT_VIEW.  As a result the structure editor returned 403 Access Denied
-- on every load (grade-levels / subjects lookups), even though the route
-- itself is covered by PROGRAM_VIEW.
--
-- This migration completes the V104 grant set.  READ-only, consistent with
-- the *-VIEW model for reference dictionaries.
-- =============================================================================

WITH content_manager_role AS (
    SELECT id FROM roles WHERE code = 'CONTENT_MANAGER'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT cmr.id, p.id
FROM content_manager_role cmr
CROSS JOIN permissions p
WHERE p.code IN (
    'GRADE_LEVEL_VIEW',
    'SUBJECT_VIEW'
)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = cmr.id
      AND rp.permission_id = p.id
);
