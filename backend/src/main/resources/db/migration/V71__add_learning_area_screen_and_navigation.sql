-- =============================================================================
-- V71: Add LEARNING_AREA screen and navigation
-- =============================================================================

-- Register screen
INSERT INTO screens (code, title_key, is_system)
VALUES ('REFERENCE_LEARNING_AREAS', 'screen.reference_learning_areas', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Link screen to LEARNING_AREA_MANAGE (Dictionary model: sidebar checks MANAGE)
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_LEARNING_AREAS'
  AND p.code = 'LEARNING_AREA_MANAGE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id
        AND sp.permission_id = p.id
  );

-- i18n key for screen title
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES ('screen.reference_learning_areas', 'EN', 'Learning Areas', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
