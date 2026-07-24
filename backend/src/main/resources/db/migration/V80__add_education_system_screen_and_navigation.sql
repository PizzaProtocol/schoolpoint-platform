-- =============================================================================
-- V80: Add EDUCATION_SYSTEM screen and navigation
-- =============================================================================
-- Registers the Education Systems module in the screen/navigation system
-- so it appears in the Sidebar for users with EDUCATION_SYSTEM_VIEW permission.
--
-- Pattern follows V71 (Learning Areas) + V73 (fix architecture).
-- =============================================================================

-- =============================================================================
-- 1. Register screen
-- =============================================================================
INSERT INTO screens (code, title_key, is_system)
VALUES ('REFERENCE_EDUCATION_SYSTEMS', 'screen.reference_education_systems', TRUE)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Link screen to EDUCATION_SYSTEM_VIEW permission
--    Sidebar checks VIEW permission (not MANAGE) — same pattern as Learning Areas.
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_EDUCATION_SYSTEMS'
  AND p.code = 'EDUCATION_SYSTEM_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id
        AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. Create navigation_items entry
--    Parent: DICTIONARIES group (Справочники)
--    Screen: REFERENCE_EDUCATION_SYSTEMS → checked by ScreenPermissionFilter
--    Sort order: 5 (after REFERENCE_LEARNING_AREAS = 4)
-- =============================================================================
INSERT INTO navigation_items (code, parent_id, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'REFERENCE_EDUCATION_SYSTEMS',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'navigation.referenceEducationSystems',
       'public', 'MENU',
       5, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'REFERENCE_EDUCATION_SYSTEMS'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       'ADMIN', true, true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'REFERENCE_EDUCATION_SYSTEMS');

-- =============================================================================
-- 5. i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- Screen title
    ('screen.reference_education_systems', 'EN', 'Education Systems', NOW(), NOW()),
    ('screen.reference_education_systems', 'RU', 'Образовательные системы', NOW(), NOW()),
    -- Navigation item title
    ('navigation.referenceEducationSystems', 'EN', 'Education Systems', NOW(), NOW()),
    ('navigation.referenceEducationSystems', 'RU', 'Образовательные системы', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 6. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
