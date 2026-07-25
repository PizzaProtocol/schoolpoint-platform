-- =============================================================================
-- V95: Seed Content Workspace navigation
-- =============================================================================
-- Creates the navigation structure for the Content Workspace (CONTENT).
--
-- PROBLEM
--   NavigationService does moduleRepository.findRootModules([CONTENT])
--   and receives [] because navigation_module has no records with
--   workspace = 'CONTENT'.  As a result, CONTENT_MANAGER users see an
--   empty sidebar tree.
--
-- SOLUTION
--   Seed the missing navigation data for the CONTENT workspace:
--     1. Register screens for content management sections
--     2. Link screens to required permissions
--     3. Create CONTENT_STUDIO navigation module
--     4. Create navigation_items under CONTENT_STUDIO
--     5. Assign content permissions to CONTENT_MANAGER role
--     6. Add i18n translations (EN + RU)
--     7. Bump navigation version
--
-- ARCHITECTURAL COMPLIANCE
--   ✓ Follows the existing ADMIN/SYSTEM navigation seed pattern
--   ✓ Uses existing navigation_module / navigation_item / screen / screen_permissions model
--   ✓ No special-case if for CONTENT in NavigationService
--   ✓ No programmatic menu generation
--   ✓ No temporary workarounds
--   ✓ Idempotent (ON CONFLICT / WHERE NOT EXISTS)
-- =============================================================================

-- =============================================================================
-- 1. Register screens
-- =============================================================================
INSERT INTO screens (code, title_key, is_system)
VALUES ('CONTENT_DASHBOARD', 'screen.content_dashboard', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('TOPICS', 'screen.topics', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('TOPIC_PROPOSALS', 'screen.topic_proposals', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('LESSONS', 'screen.lessons', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('EXERCISES', 'screen.exercises', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('QUIZZES', 'screen.quizzes', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO screens (code, title_key, is_system)
VALUES ('SCENARIOS', 'screen.scenarios', TRUE)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Link screens to required permissions
-- =============================================================================

-- CONTENT_DASHBOARD requires CONTENT_WORKSPACE (derived permission)
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'CONTENT_DASHBOARD'
  AND p.code = 'CONTENT_WORKSPACE'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- TOPICS requires TOPIC_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'TOPICS'
  AND p.code = 'TOPIC_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- TOPIC_PROPOSALS requires TOPIC_PROPOSAL_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'TOPIC_PROPOSALS'
  AND p.code = 'TOPIC_PROPOSAL_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- LESSONS requires LESSON_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'LESSONS'
  AND p.code = 'LESSON_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- EXERCISES requires ACTIVITY_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'EXERCISES'
  AND p.code = 'ACTIVITY_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- QUIZZES requires QUIZ_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'QUIZZES'
  AND p.code = 'QUIZ_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- SCENARIOS requires CURRICULUM_VIEW
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'SCENARIOS'
  AND p.code = 'CURRICULUM_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. Create CONTENT_STUDIO navigation module
-- =============================================================================
INSERT INTO navigation_module (code, workspace, title_key, icon, sort_order, visible, active)
VALUES ('CONTENT_STUDIO', 'CONTENT', 'navigation.module.contentStudio', 'dashboard_customize', 1, true, true)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 4. Create navigation items under CONTENT_STUDIO module
-- =============================================================================
-- All items are direct children of the module (no parent_id, module_id set).
-- NavigationService.collectModuleChildren will use them directly (not legacy
-- GROUP wrappers) because their code differs from the module code.

-- 4a. Content Dashboard
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'CONTENT_DASHBOARD',
       'navigation.contentDashboard',
       'dashboard', 'MENU',
       1, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'CONTENT_DASHBOARD'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'CONTENT_DASHBOARD' AND workspace = 'CONTENT'
);

-- 4b. Topics
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'TOPIC_LIST',
       'navigation.topicList',
       'topic', 'MENU',
       2, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'TOPICS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'TOPIC_LIST' AND workspace = 'CONTENT'
);

-- 4c. Topic Proposals
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'TOPIC_PROPOSAL_LIST',
       'navigation.topicProposalList',
       'rate_review', 'MENU',
       3, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'TOPIC_PROPOSALS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'TOPIC_PROPOSAL_LIST' AND workspace = 'CONTENT'
);

-- 4d. Lessons
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'LESSON_LIST',
       'navigation.lessonList',
       'menu_book', 'MENU',
       4, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'LESSONS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'LESSON_LIST' AND workspace = 'CONTENT'
);

-- 4e. Exercises
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'EXERCISE_LIST',
       'navigation.exerciseList',
       'fitness_center', 'MENU',
       5, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'EXERCISES'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'EXERCISE_LIST' AND workspace = 'CONTENT'
);

-- 4f. Quizzes
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'QUIZ_LIST',
       'navigation.quizList',
       'quiz', 'MENU',
       6, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'QUIZZES'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'QUIZ_LIST' AND workspace = 'CONTENT'
);

-- 4g. Scenarios
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'SCENARIO_LIST',
       'navigation.scenarioList',
       'schema', 'MENU',
       7, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'SCENARIOS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'SCENARIO_LIST' AND workspace = 'CONTENT'
);

-- =============================================================================
-- 5. Assign content permissions to CONTENT_MANAGER role
-- =============================================================================
-- CONTENT_MANAGER needs VIEW-level permissions for screen access plus
-- full CRUD for content management.  CONTENT_WORKSPACE is derived
-- automatically by WorkspacePermissionResolver — never stored in
-- role_permissions.
-- =============================================================================
WITH content_manager_role AS (
    SELECT id FROM roles WHERE code = 'CONTENT_MANAGER'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT cmr.id, p.id
FROM content_manager_role cmr
CROSS JOIN permissions p
WHERE p.code IN (

    -- Topics — full lifecycle
    'TOPIC_VIEW',
    'TOPIC_CREATE',
    'TOPIC_EDIT',
    'TOPIC_DELETE',
    'TOPIC_PUBLISH',
    'TOPIC_ARCHIVE',
    'TOPIC_RESTORE',

    -- Topic proposals — full lifecycle
    'TOPIC_PROPOSAL_VIEW',
    'TOPIC_PROPOSAL_CREATE',
    'TOPIC_PROPOSAL_MODERATE',

    -- Lessons — full lifecycle
    'LESSON_VIEW',
    'LESSON_CREATE',
    'LESSON_EDIT',
    'LESSON_DELETE',
    'LESSON_PUBLISH',
    'LESSON_ARCHIVE',
    'LESSON_RESTORE',

    -- Activities (Exercises) — full lifecycle
    'ACTIVITY_VIEW',
    'ACTIVITY_CREATE',
    'ACTIVITY_EDIT',
    'ACTIVITY_DELETE',
    'ACTIVITY_PUBLISH',
    'ACTIVITY_ARCHIVE',
    'ACTIVITY_RESTORE',

    -- Quizzes — full lifecycle
    'QUIZ_VIEW',
    'QUIZ_CREATE',
    'QUIZ_EDIT',
    'QUIZ_DELETE',
    'QUIZ_PUBLISH',
    'QUIZ_ARCHIVE',
    'QUIZ_REVIEW',
    'QUIZ_RESTORE',

    -- Questions — full lifecycle
    'QUESTION_VIEW',
    'QUESTION_CREATE',
    'QUESTION_EDIT',
    'QUESTION_DELETE',
    'QUESTION_PUBLISH',
    'QUESTION_ARCHIVE',

    -- Curriculum (Scenarios) — full lifecycle
    'CURRICULUM_VIEW',
    'CURRICULUM_CREATE',
    'CURRICULUM_EDIT',
    'CURRICULUM_PUBLISH',
    'CURRICULUM_ARCHIVE',
    'CURRICULUM_RESTORE'

)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = cmr.id
      AND rp.permission_id = p.id
);

-- =============================================================================
-- 6. Add i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- Screen titles
    ('screen.content_dashboard', 'EN', 'Content Dashboard', NOW(), NOW()),
    ('screen.content_dashboard', 'RU', 'Контент-центр', NOW(), NOW()),
    ('screen.topics', 'EN', 'Topics', NOW(), NOW()),
    ('screen.topics', 'RU', 'Темы', NOW(), NOW()),
    ('screen.topic_proposals', 'EN', 'Topic Proposals', NOW(), NOW()),
    ('screen.topic_proposals', 'RU', 'Запросы тем', NOW(), NOW()),
    ('screen.lessons', 'EN', 'Lessons', NOW(), NOW()),
    ('screen.lessons', 'RU', 'Уроки', NOW(), NOW()),
    ('screen.exercises', 'EN', 'Exercises', NOW(), NOW()),
    ('screen.exercises', 'RU', 'Упражнения', NOW(), NOW()),
    ('screen.quizzes', 'EN', 'Quizzes', NOW(), NOW()),
    ('screen.quizzes', 'RU', 'Тесты', NOW(), NOW()),
    ('screen.scenarios', 'EN', 'Scenarios', NOW(), NOW()),
    ('screen.scenarios', 'RU', 'Сценарии', NOW(), NOW()),
    -- Module title
    ('navigation.module.contentStudio', 'EN', 'Content Studio', NOW(), NOW()),
    ('navigation.module.contentStudio', 'RU', 'Контент-студия', NOW(), NOW()),
    -- Navigation item titles
    ('navigation.contentDashboard', 'EN', 'Dashboard', NOW(), NOW()),
    ('navigation.contentDashboard', 'RU', 'Дашборд', NOW(), NOW()),
    ('navigation.topicList', 'EN', 'Topics', NOW(), NOW()),
    ('navigation.topicList', 'RU', 'Темы', NOW(), NOW()),
    ('navigation.topicProposalList', 'EN', 'Topic Proposals', NOW(), NOW()),
    ('navigation.topicProposalList', 'RU', 'Запросы тем', NOW(), NOW()),
    ('navigation.lessonList', 'EN', 'Lessons', NOW(), NOW()),
    ('navigation.lessonList', 'RU', 'Уроки', NOW(), NOW()),
    ('navigation.exerciseList', 'EN', 'Exercises', NOW(), NOW()),
    ('navigation.exerciseList', 'RU', 'Упражнения', NOW(), NOW()),
    ('navigation.quizList', 'EN', 'Quizzes', NOW(), NOW()),
    ('navigation.quizList', 'RU', 'Тесты', NOW(), NOW()),
    ('navigation.scenarioList', 'EN', 'Scenarios', NOW(), NOW()),
    ('navigation.scenarioList', 'RU', 'Сценарии', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 7. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
