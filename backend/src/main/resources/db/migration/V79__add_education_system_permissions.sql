-- =============================================================================
-- V78: Add EDUCATION_SYSTEM permissions
-- =============================================================================

-- =============================================================================
-- 1. Create EDUCATION_SYSTEM_VIEW permission if missing
-- =============================================================================
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'EDUCATION_SYSTEM_VIEW', 'View Education Systems',
       'EDUCATION_SYSTEM', true, true, 'EDUCATION_SYSTEM',
       'View education systems.',
       'View education systems for selection in forms and ComboBox. Does not allow creating or modifying education systems.'
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'EDUCATION_SYSTEM_VIEW');

-- =============================================================================
-- 2. Assign to ADMINISTRATOR and SYSTEM_ADMIN roles
-- =============================================================================
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r
JOIN permissions p ON p.code = 'EDUCATION_SYSTEM_VIEW'
WHERE r.code IN ('ADMINISTRATOR', 'SYSTEM_ADMIN')
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- =============================================================================
-- 3. i18n translations
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('permission.education_system_view.name',        'EN', 'View Education Systems',                NOW(), NOW()),
    ('permission.education_system_view.description',  'EN', 'View education systems',                NOW(), NOW()),
    ('permission.education_system_view.name',        'RU', 'Просмотр образовательных систем',       NOW(), NOW()),
    ('permission.education_system_view.description',  'RU', 'Просмотр образовательных систем',       NOW(), NOW()),
    ('permission.category.education_system',         'EN', 'Education Systems',                      NOW(), NOW()),
    ('permission.category.education_system',         'RU', 'Образовательные системы',                NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 4. Reset sequence to MAX(id) to prevent future conflicts
-- =============================================================================
SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));
