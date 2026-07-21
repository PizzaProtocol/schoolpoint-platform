-- =============================================================================
-- V70: Add LEARNING_AREA permissions
-- =============================================================================

-- Внимание: колонка description удалена в V58.
-- Используем short_description, long_description, domain (enum permission_domain).
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
VALUES
    (1453, 'LEARNING_AREA_MANAGE', 'Manage Learning Areas',
     'CURRICULUM', true, true, 'CURRICULUM',
     'Manage learning areas.',
     'Create, update, and delete learning areas. Does not allow managing subjects or subject types.'),
    (1454, 'LEARNING_AREA_VIEW', 'View Learning Areas',
     'CURRICULUM', true, true, 'CURRICULUM',
     'View learning areas.',
     'View learning areas for selection in forms and ComboBox. Does not allow creating or modifying learning areas.')
ON CONFLICT (id) DO NOTHING;

-- Assign to ADMINISTRATOR and SYSTEM_ADMIN roles
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('ADMINISTRATOR', 'SYSTEM_ADMIN')
  AND p.code IN ('LEARNING_AREA_MANAGE', 'LEARNING_AREA_VIEW')
ON CONFLICT DO NOTHING;

-- i18n keys
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('permission.learning_area_manage.name',        'EN', 'Manage Learning Areas',       NOW(), NOW()),
    ('permission.learning_area_manage.description',  'EN', 'Manage learning areas',       NOW(), NOW()),
    ('permission.learning_area_view.name',           'EN', 'View Learning Areas',          NOW(), NOW()),
    ('permission.learning_area_view.description',    'EN', 'View learning areas for selection in forms and ComboBox', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
