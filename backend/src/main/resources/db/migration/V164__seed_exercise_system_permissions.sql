-- Seed EXERCISE_SYSTEM permissions for managing system-level exercises
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
SELECT v.code, v.name, v.short_desc, v.long_desc, v.category, v.domain::permission_domain, true, true, NOW(), NOW()
FROM (VALUES
    ('EXERCISE_SYSTEM_CREATE', 'Создание системных упражнений',  'Создание системных упражнений',  'Позволяет создавать упражнения системного уровня (без привязки к школе).',  'CONTENT', 'CURRICULUM'),
    ('EXERCISE_SYSTEM_EDIT',   'Редактирование системных упражнений', 'Изменение системных упражнений', 'Позволяет изменять содержание системных упражнений.',                     'CONTENT', 'CURRICULUM'),
    ('EXERCISE_SYSTEM_DELETE', 'Удаление системных упражнений',  'Удаление системных упражнений',  'Позволяет удалять упражнения системного уровня.',                         'CONTENT', 'CURRICULUM')
) AS v(code, name, short_desc, long_desc, category, domain)
WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

-- Grant EXERCISE_SYSTEM_DELETE to CONTENT_MANAGER
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER' AND p.code = 'EXERCISE_SYSTEM_DELETE'
ON CONFLICT DO NOTHING;
