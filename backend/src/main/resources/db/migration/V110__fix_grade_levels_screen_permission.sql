-- =============================================================================
-- V110: Fix REFERENCE_GRADES screen permission – switch from MANAGE to VIEW
-- =============================================================================
--
-- History:
--   V38: REFERENCE_GRADES screen created with GRADE_LEVEL_VIEW
--   V47: Changed to GRADE_LEVEL_MANAGE (along with other dictionaries)
--   V73: REFERENCE_LEARNING_AREAS fixed back to LEARNING_AREA_VIEW
--   V80: REFERENCE_EDUCATION_SYSTEMS created with EDUCATION_SYSTEM_VIEW (correct)
--   V110: REFERENCE_GRADES fixed back to GRADE_LEVEL_VIEW
--
-- Rationale:
--   The project's architecture follows the *-VIEW model for all reference screens:
--     Sidebar visibility  → *_VIEW
--     Route guard          → *_VIEW
--     CRUD operations      → their own specific permissions
--   GRADE_LEVEL_MANAGE was introduced by V47 but contradicts the pattern
--   established by V73 and V80.
-- =============================================================================

-- =============================================================================
-- 1. Remove GRADE_LEVEL_MANAGE requirement from REFERENCE_GRADES screen
-- =============================================================================
DELETE FROM screen_permissions
WHERE screen_id = (SELECT id FROM screens WHERE code = 'REFERENCE_GRADES')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'GRADE_LEVEL_MANAGE');

-- =============================================================================
-- 2. Add GRADE_LEVEL_VIEW requirement to REFERENCE_GRADES screen
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_GRADES'
  AND p.code = 'GRADE_LEVEL_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
