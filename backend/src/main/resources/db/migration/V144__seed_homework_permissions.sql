-- =============================================================================
-- V144: Seed HOMEWORK permissions
-- =============================================================================

-- 1. Insert HOMEWORK permissions
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
SELECT v.code, v.name, v.short_desc, v.long_desc, v.category, v.domain::permission_domain, true, true, NOW(), NOW()
FROM (VALUES
    ('HOMEWORK_VIEW',   'View Homework',   'View homework assignments',   'View homework assignments for students and teachers', 'CURRICULUM', 'CURRICULUM'),
    ('HOMEWORK_CREATE', 'Create Homework',  'Create new homework',         'Create new homework assignments',                     'CURRICULUM', 'CURRICULUM'),
    ('HOMEWORK_EDIT',   'Edit Homework',    'Edit homework assignments',   'Edit homework assignments',                           'CURRICULUM', 'CURRICULUM'),
    ('HOMEWORK_DELETE', 'Delete Homework',  'Delete homework assignments', 'Delete homework assignments',                          'CURRICULUM', 'CURRICULUM'),
    ('HOMEWORK_ARCHIVE','Archive Homework', 'Archive homework',            'Archive homework assignments',                         'CURRICULUM', 'CURRICULUM'),
    ('HOMEWORK_RESTORE','Restore Homework', 'Restore homework',            'Restore archived homework assignments',                 'CURRICULUM', 'CURRICULUM')
) AS v(code, name, short_desc, long_desc, category, domain)
WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

-- 2. Assign to CONTENT_MANAGER role
WITH target_role AS (
    SELECT id FROM roles WHERE code = 'CONTENT_MANAGER'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM target_role r
CROSS JOIN permissions p
WHERE p.code IN ('HOMEWORK_VIEW', 'HOMEWORK_CREATE', 'HOMEWORK_EDIT', 'HOMEWORK_DELETE', 'HOMEWORK_ARCHIVE', 'HOMEWORK_RESTORE')
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
);

-- 3. Assign to ADMINISTRATOR role
WITH target_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM target_role r
CROSS JOIN permissions p
WHERE p.code IN ('HOMEWORK_VIEW', 'HOMEWORK_CREATE', 'HOMEWORK_EDIT', 'HOMEWORK_DELETE', 'HOMEWORK_ARCHIVE', 'HOMEWORK_RESTORE')
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
);

-- 4. Assign to TEACHER role
WITH target_role AS (
    SELECT id FROM roles WHERE code = 'TEACHER'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM target_role r
CROSS JOIN permissions p
WHERE p.code IN ('HOMEWORK_VIEW', 'HOMEWORK_CREATE', 'HOMEWORK_EDIT', 'HOMEWORK_DELETE', 'HOMEWORK_ARCHIVE', 'HOMEWORK_RESTORE')
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
);
