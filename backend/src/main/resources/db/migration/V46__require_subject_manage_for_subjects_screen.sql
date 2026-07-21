-- =============================================================================
-- V46: Require SUBJECT_MANAGE permission for REFERENCE_SUBJECTS screen
-- =============================================================================
--
-- Проблема
--   Экран "Предметы" (REFERENCE_SUBJECTS) был доступен по SUBJECT_VIEW.
--   Это означало, что пользователи, которые могут только выбирать предметы
--   в ComboBox (достаточно SUBJECT_VIEW), видели в меню административный
--   раздел "Предметы", хотя управлять справочником не могли.
--
-- Бизнес-требование
--   Использование справочника (SUBJECT_VIEW):
--     - получать список предметов
--     - искать предметы
--     - выбирать предмет в ComboBox
--     - использовать при создании программ, уроков, тестов
--   Управление справочником (SUBJECT_MANAGE):
--     - открыть экран "Предметы"
--     - просматривать, создавать, редактировать, архивировать, удалять
--
-- Решение
--   Изменить screen_permissions для REFERENCE_SUBJECTS:
--     SUBJECT_VIEW → SUBJECT_MANAGE
-- =============================================================================

-- Delete old mapping (SUBJECT_VIEW)
DELETE FROM screen_permissions
WHERE screen_id = (SELECT id FROM screens WHERE code = 'REFERENCE_SUBJECTS')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'SUBJECT_VIEW');

-- Insert new mapping (SUBJECT_MANAGE)
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SUBJECTS'
  AND p.code = 'SUBJECT_MANAGE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id
        AND sp.permission_id = p.id
  );
