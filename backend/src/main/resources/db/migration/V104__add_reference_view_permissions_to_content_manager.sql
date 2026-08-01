-- =============================================================================
-- V104: Add reference view permissions to CONTENT_MANAGER role
-- =============================================================================
-- CONTENT_MANAGER needs READ-level access to reference dictionaries so the
-- Content Studio context selector (EducationSystem → Program → Grade → Subject)
-- can function.  These are VIEW-only — no CREATE/EDIT/DELETE.
--
-- Without these the whole workspace becomes unusable because every lookup
-- in the context cascade returns 403.
-- =============================================================================

WITH content_manager_role AS (
    SELECT id FROM roles WHERE code = 'CONTENT_MANAGER'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT cmr.id, p.id
FROM content_manager_role cmr
CROSS JOIN permissions p
WHERE p.code IN (

    -- Education system — needed for the first level of context selection
    'EDUCATION_SYSTEM_VIEW',

    -- Programs — needed to list programs after selecting an education system
    'PROGRAM_VIEW',

    -- Curriculum grade subjects — needed for subject and grade lookups
    'CURRICULUM_GRADE_SUBJECT_VIEW'

)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = cmr.id
      AND rp.permission_id = p.id
);
