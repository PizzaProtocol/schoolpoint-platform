-- =============================================================================
-- V73: Fix LEARNING_AREA permissions and navigation architecture
-- =============================================================================
-- Root cause:
--   V70 attempted to insert LEARNING_AREA_MANAGE (id=1453) and
--   LEARNING_AREA_VIEW (id=1454) with ON CONFLICT (id) DO NOTHING.
--   Since V48 consumed IDs 1453-1483 via auto-increment, the INSERT was
--   silently skipped — the permissions were never created.
--
--   V71 created REFERENCE_LEARNING_AREAS screen but its screen_permissions
--   link was also skipped because the permission didn't exist.
--
-- Fix (this migration):
--   1. Create LEARNING_AREA_MANAGE/VIEW (by code, not by ID)
--   2. Assign to ADMINISTRATOR + SYSTEM_ADMIN
--   3. Link REFERENCE_LEARNING_AREAS screen to LEARNING_AREA_VIEW (not MANAGE)
--   4. Remove stale V71 MANAGE link if present
--   5. Create navigation_items entry for backend-driven sidebar
--   6. Add i18n translations (EN + RU)
--   7. Reset sequence
-- =============================================================================

-- =============================================================================
-- 1. Create LEARNING_AREA_MANAGE if missing (by code, not by ID)
-- =============================================================================
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'LEARNING_AREA_MANAGE', 'Управление учебными областями',
       'CURRICULUM', true, true, 'CURRICULUM',
       'Управление учебными областями.',
       'Создание, редактирование и удаление учебных областей. Не включает управление предметами и типами предметов.'
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'LEARNING_AREA_MANAGE');

-- =============================================================================
-- 2. Create LEARNING_AREA_VIEW if missing (by code, not by ID)
-- =============================================================================
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'LEARNING_AREA_VIEW', 'Просмотр учебных областей',
       'CURRICULUM', true, true, 'CURRICULUM',
       'Просмотр учебных областей.',
       'Просмотр учебных областей для выбора в формах и ComboBox. Не позволяет создавать или изменять учебные области.'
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
-- 4. Fix screen_permissions for REFERENCE_LEARNING_AREAS
--    V71 (wrongly) linked to LEARNING_AREA_MANAGE. Sidebar must check VIEW.
-- =============================================================================
-- 4a. Remove stale V71 MANAGE link
DELETE FROM screen_permissions sp
WHERE EXISTS (
    SELECT 1 FROM screens s, permissions p
    WHERE s.id = sp.screen_id
      AND p.id = sp.permission_id
      AND s.code = 'REFERENCE_LEARNING_AREAS'
      AND p.code = 'LEARNING_AREA_MANAGE'
);

-- 4b. Link to LEARNING_AREA_VIEW (correct permission for sidebar visibility)
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_LEARNING_AREAS'
  AND p.code = 'LEARNING_AREA_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 5. Create navigation_items entry for backend-driven sidebar
--    Parent: DICTIONARIES group (Справочники)
--    Screen: REFERENCE_LEARNING_AREAS → checked by ScreenPermissionFilter
-- =============================================================================
INSERT INTO navigation_items (code, parent_id, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'REFERENCE_LEARNING_AREAS',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'navigation.referenceLearningAreas',
       'school', 'MENU',
       4, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'REFERENCE_LEARNING_AREAS'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       'ADMIN', true, true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'REFERENCE_LEARNING_AREAS');

-- =============================================================================
-- 6. i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- Permission names & descriptions (EN)
    ('permission.learning_area_manage.name',        'EN', 'Manage Learning Areas',       NOW(), NOW()),
    ('permission.learning_area_manage.description',  'EN', 'Manage learning areas',       NOW(), NOW()),
    ('permission.learning_area_view.name',           'EN', 'View Learning Areas',          NOW(), NOW()),
    ('permission.learning_area_view.description',    'EN', 'View learning areas for selection in forms and ComboBox', NOW(), NOW()),
    -- Permission names & descriptions (RU)
    ('permission.learning_area_manage.name',        'RU', 'Управление учебными областями',       NOW(), NOW()),
    ('permission.learning_area_manage.description',  'RU', 'Управление учебными областями',       NOW(), NOW()),
    ('permission.learning_area_view.name',           'RU', 'Просмотр учебных областей',          NOW(), NOW()),
    ('permission.learning_area_view.description',    'RU', 'Просмотр учебных областей для выбора в формах и ComboBox', NOW(), NOW()),
    -- Navigation item title (EN + RU)
    ('navigation.referenceLearningAreas',           'EN', 'Learning Areas',                NOW(), NOW()),
    ('navigation.referenceLearningAreas',           'RU', 'Учебные области',               NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 7. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();

-- =============================================================================
-- 8. Reset permissions sequence to MAX(id)
-- =============================================================================
SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));
