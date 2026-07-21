-- =============================================================================
-- V39: Seed missing permissions and screen_permissions
-- =============================================================================
-- V38 ran before the required permissions existed in the database, resulting
-- in 10 of 13 expected screen_permissions rows. This migration:
--   1. Inserts missing permissions (from permission-catalog.yaml)
--   2. Inserts missing screen_permission mappings
--   3. Validates completeness
-- =============================================================================

-- =============================================================================
-- 1. Seed missing permission codes
-- =============================================================================
-- These are defined in permission-catalog.yaml and required for screen access.
INSERT INTO permissions (code, name, description, name_key, description_key, category, active, assignable, created_at, updated_at)
VALUES
    ('SUBJECT_VIEW',     'View Subjects',      'View school subjects',             'permission.subject_view.name',     'permission.subject_view.description',     'CURRICULUM',   TRUE, TRUE, NOW(), NOW()),
    ('GRADE_LEVEL_VIEW', 'View Grade Levels',  'View school grade levels',         'permission.grade_level_view.name',  'permission.grade_level_view.description',  'CURRICULUM',   TRUE, TRUE, NOW(), NOW()),
    ('SCHOOL_VIEW',      'View Schools',       'View school information',          'permission.school_view.name',       'permission.school_view.description',       'ORGANIZATION', TRUE, TRUE, NOW(), NOW()),
    ('SCHOOL_CREATE',    'Create School',      'Create new schools',               'permission.school_create.name',     'permission.school_create.description',     'ORGANIZATION', TRUE, TRUE, NOW(), NOW()),
    ('SCHOOL_EDIT',      'Edit School',        'Edit school information',          'permission.school_edit.name',       'permission.school_edit.description',       'ORGANIZATION', TRUE, TRUE, NOW(), NOW()),
    ('SCHOOL_DELETE',    'Delete School',      'Delete schools',                   'permission.school_delete.name',     'permission.school_delete.description',     'ORGANIZATION', TRUE, TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Insert missing screen_permissions
-- =============================================================================
-- Only inserts rows that don't already exist (idempotent).
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM (
    VALUES
        ('REFERENCE_SUBJECTS', 'SUBJECT_VIEW'),
        ('REFERENCE_SCHOOLS',  'SCHOOL_VIEW'),
        ('REFERENCE_GRADES',   'GRADE_LEVEL_VIEW')
) AS m(screen_code, permission_code)
INNER JOIN screens s ON s.code = m.screen_code
INNER JOIN permissions p ON p.code = m.permission_code
ON CONFLICT (screen_id, permission_id) DO NOTHING;

-- =============================================================================
-- 3. Validate completeness
-- =============================================================================
DO $$
DECLARE
    expected CONSTANT integer := 13;
    actual integer;
BEGIN
    SELECT COUNT(*) INTO actual
    FROM screen_permissions sp
    JOIN screens s ON sp.screen_id = s.id
    WHERE s.code IN ('DASHBOARD', 'MY_DASHBOARD', 'SYS_DASHBOARD', 'USERS', 'ROLES',
                     'ROLE_ASSIGNMENT', 'PERMISSIONS', 'REFERENCE_SUBJECTS',
                     'REFERENCE_SCHOOLS', 'REFERENCE_GRADES', 'AUDIT', 'SETTINGS');

    IF actual < expected THEN
        RAISE WARNING 'ScreenPermission incomplete: expected %, got %. '
                      'Run the validation query to identify missing mappings.',
                      expected, actual;
    END IF;
END $$;
