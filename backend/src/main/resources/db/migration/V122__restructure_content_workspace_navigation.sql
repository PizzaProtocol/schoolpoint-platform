-- =============================================================================
-- V100: Restructure Content Workspace navigation
-- =============================================================================
-- The Content Studio no longer has standalone Topics / Lessons / Exercises
-- sections — educational content is managed inside the Programs workspace
-- (Program → Curriculum → Topics → Lessons).  This migration replaces the
-- three legacy menu items with a single "Programs" (Учебные планы) entry
-- that becomes the primary entry point for educational content management.
--
-- CHANGES
--   1. Register PROGRAMS screen and link it to PROGRAM_VIEW
--   2. Create CONTENT_WORKSPACE_ACCESS permission (derived workspace
--      permission, single source of truth: Workspace.CONTENT.getPermissionCode())
--      and re-point the CONTENT_DASHBOARD screen to it — previously the
--      screen required CONTENT_WORKSPACE, which no role receives, so the
--      backend always filtered out its own dashboard item.
--   3. Add PROGRAM_LIST navigation item (sort_order 2)
--   4. Deactivate TOPIC_LIST / LESSON_LIST / EXERCISE_LIST (enabled = false
--      excludes them from the active-item query, visible = false as defense)
--   5. Renumber remaining items: TOPIC_PROPOSAL_LIST=3, QUIZ_LIST=4,
--      SCENARIO_LIST=5
--   6. i18n translations (EN + RU) and navigation version bump
--
-- ARCHITECTURAL COMPLIANCE
--   ✓ Workspace permissions stay derived (WorkspacePermissionResolver) —
--     CONTENT_WORKSPACE_ACCESS is added to the catalog only so screens can
--     reference the derived code; it is never stored in role_permissions
--   ✓ Idempotent (ON CONFLICT / WHERE NOT EXISTS / NOT EXISTS)
-- =============================================================================

-- =============================================================================
-- 1. Register PROGRAMS screen
-- =============================================================================
INSERT INTO screens (code, title_key, is_system)
VALUES ('PROGRAMS', 'screen.programs', TRUE)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Link PROGRAMS screen to PROGRAM_VIEW
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'PROGRAMS'
  AND p.code = 'PROGRAM_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. Fix CONTENT_DASHBOARD screen permission
-- =============================================================================

-- 3a. Derived workspace permission catalog row.  Workspace.CONTENT derives
--     CONTENT_WORKSPACE_ACCESS for CONTENT_MANAGER (WorkspacePermissionResolver);
--     screens that require workspace access must reference this exact code.
INSERT INTO permissions (id, code, name, category, active, assignable,
                         short_description, long_description, domain)
VALUES (1499, 'CONTENT_WORKSPACE_ACCESS',
        'Content Workspace Access',
        'WORKSPACE', true, false,
        'Access to the content management workspace',
        'Derived workspace permission resolved from the user''s primary role (CONTENT_MANAGER). Never stored in role_permissions.',
        'WORKSPACE')
ON CONFLICT (code) DO NOTHING;

-- 3b. Re-point CONTENT_DASHBOARD from the non-assigned CONTENT_WORKSPACE
--     to the derived CONTENT_WORKSPACE_ACCESS code.
DELETE FROM screen_permissions sp
USING screens s, permissions p
WHERE sp.screen_id = s.id
  AND sp.permission_id = p.id
  AND s.code = 'CONTENT_DASHBOARD'
  AND p.code = 'CONTENT_WORKSPACE';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'CONTENT_DASHBOARD'
  AND p.code = 'CONTENT_WORKSPACE_ACCESS'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 4. Add PROGRAM_LIST navigation item (first section of Content Studio)
-- =============================================================================
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'PROGRAM_LIST',
       'navigation.programList',
       'library_books', 'MENU',
       2, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'PROGRAMS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'PROGRAM_LIST' AND workspace = 'CONTENT'
);

-- =============================================================================
-- 5. Deactivate legacy sections
-- =============================================================================
UPDATE navigation_items
SET enabled = false, visible = false, updated_at = NOW()
WHERE workspace = 'CONTENT'
  AND code IN ('TOPIC_LIST', 'LESSON_LIST', 'EXERCISE_LIST');

-- =============================================================================
-- 6. Renumber remaining items
-- =============================================================================
UPDATE navigation_items
SET sort_order = 3, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'TOPIC_PROPOSAL_LIST';

UPDATE navigation_items
SET sort_order = 4, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'QUIZ_LIST';

UPDATE navigation_items
SET sort_order = 5, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'SCENARIO_LIST';

-- =============================================================================
-- 7. Add i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('screen.programs', 'EN', 'Programs', NOW(), NOW()),
    ('screen.programs', 'RU', 'Учебные планы', NOW(), NOW()),
    ('navigation.programList', 'EN', 'Programs', NOW(), NOW()),
    ('navigation.programList', 'RU', 'Учебные планы', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 8. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
