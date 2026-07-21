-- =============================================================================
-- V47: Require MANAGE-level permissions for dictionary screens
-- =============================================================================
--
-- Бизнес-логика:
--   Экран справочника отображается в навигации только пользователям,
--   имеющим право управлять соответствующей сущностью (MANAGE / CREATE).
--   Права только на просмотр (VIEW) не открывают доступ к экрану.
--
-- Изменения:
--   REFERENCE_SUBJECTS → SUBJECT_MANAGE  (уже V46, идемпотентная вставка)
--   REFERENCE_SCHOOLS  → SCHOOL_CREATE   (CRUD-модель, MANAGE отсутствует)
--   REFERENCE_GRADES   → GRADE_LEVEL_VIEW → GRADE_LEVEL_MANAGE
-- =============================================================================

-- =============================================================================
-- 1. REFERENCE_SUBJECTS: SUBJECT_MANAGE (гарантия идемпотентности)
-- =============================================================================
DELETE FROM screen_permissions
WHERE screen_id = (SELECT id FROM screens WHERE code = 'REFERENCE_SUBJECTS')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'SUBJECT_VIEW')
  AND EXISTS (SELECT 1 FROM permissions WHERE code = 'SUBJECT_MANAGE');

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SUBJECTS'
  AND p.code = 'SUBJECT_MANAGE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 2. REFERENCE_SCHOOLS: SCHOOL_VIEW → SCHOOL_CREATE
--    (SCHOOL использует CRUD-модель, SCHOOL_MANAGE не существует)
-- =============================================================================
DELETE FROM screen_permissions
WHERE screen_id = (SELECT id FROM screens WHERE code = 'REFERENCE_SCHOOLS')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'SCHOOL_VIEW');

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SCHOOLS'
  AND p.code = 'SCHOOL_CREATE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. REFERENCE_GRADES: GRADE_LEVEL_VIEW → GRADE_LEVEL_MANAGE
-- =============================================================================
DELETE FROM screen_permissions
WHERE screen_id = (SELECT id FROM screens WHERE code = 'REFERENCE_GRADES')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'GRADE_LEVEL_VIEW');

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_GRADES'
  AND p.code = 'GRADE_LEVEL_MANAGE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );
