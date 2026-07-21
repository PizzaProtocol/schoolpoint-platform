-- =============================================================================
-- V72: Fix missing LEARNING_AREA permissions
-- =============================================================================
-- Root cause:
--   V48 inserted 31 permissions without explicit IDs using auto-increment,
--   consuming sequence IDs ~1453-1483.
--   V70 attempted to insert LEARNING_AREA_MANAGE (id=1453) and
--   LEARNING_AREA_VIEW (id=1454) with ON CONFLICT (id) DO NOTHING.
--   Since IDs 1453-1454 were already taken by V48's permissions, the INSERT
--   was silently skipped — the permissions were never created.
--
--   Consequently V70's role_permissions assignment found no matching
--   permission codes and inserted 0 rows.
--
-- Fix:
--   Insert permissions using code-based conflict detection, not ID-based.
--   Re-assign to ADMINISTRATOR and SYSTEM_ADMIN roles.
--   Re-link REFERENCE_LEARNING_AREAS screen to LEARNING_AREA_MANAGE.
-- =============================================================================

-- =============================================================================
-- 1. Create LEARNING_AREA_MANAGE if missing (by code, not by ID)
-- =============================================================================
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'LEARNING_AREA_MANAGE', 'Manage Learning Areas',
       'CURRICULUM', true, true, 'CURRICULUM',
       'Manage learning areas.',
       'Create, update, and delete learning areas. Does not allow managing subjects or subject types.'
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'LEARNING_AREA_MANAGE');

-- =============================================================================
-- 2. Create LEARNING_AREA_VIEW if missing (by code, not by ID)
-- =============================================================================
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'LEARNING_AREA_VIEW', 'View Learning Areas',
       'CURRICULUM', true, true, 'CURRICULUM',
       'View learning areas.',
       'View learning areas for selection in forms and ComboBox. Does not allow creating or modifying learning areas.'
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'LEARNING_AREA_VIEW');

-- =============================================================================
-- 3. Assign to ADMINISTRATOR and SYSTEM_ADMIN roles
-- =============================================================================
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r, permissions p
WHERE r.code IN ('ADMINISTRATOR', 'SYSTEM_ADMIN')
  AND p.code IN ('LEARNING_AREA_MANAGE', 'LEARNING_AREA_VIEW')
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- =============================================================================
-- 4. Link REFERENCE_LEARNING_AREAS screen to LEARNING_AREA_MANAGE
--    (V71's screen_permissions INSERT was also silently skipped because
--     LEARNING_AREA_MANAGE didn't exist in the permissions table)
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_LEARNING_AREAS'
  AND p.code = 'LEARNING_AREA_MANAGE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 5. i18n translations (idempotent — rerun-safe)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('permission.learning_area_manage.name',        'EN', 'Manage Learning Areas',       NOW(), NOW()),
    ('permission.learning_area_manage.description',  'EN', 'Manage learning areas',       NOW(), NOW()),
    ('permission.learning_area_view.name',           'EN', 'View Learning Areas',          NOW(), NOW()),
    ('permission.learning_area_view.description',    'EN', 'View learning areas for selection in forms and ComboBox', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 6. Reset sequence to MAX(id) to prevent future conflicts
-- =============================================================================
SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));
