-- Grant exercise CRUD + system permissions to CONTENT_MANAGER role
-- EXERCISE_*: basic CRUD on school-scoped exercises
-- EXERCISE_SYSTEM_*: allow modifying system exercises (school_id IS NULL)

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER'
  AND p.code IN (
    'EXERCISE_VIEW', 'EXERCISE_CREATE', 'EXERCISE_EDIT', 'EXERCISE_DELETE',
    'EXERCISE_PUBLISH', 'EXERCISE_ARCHIVE',
    'EXERCISE_SYSTEM_CREATE', 'EXERCISE_SYSTEM_EDIT', 'EXERCISE_SYSTEM_DELETE'
  )
ON CONFLICT DO NOTHING;
