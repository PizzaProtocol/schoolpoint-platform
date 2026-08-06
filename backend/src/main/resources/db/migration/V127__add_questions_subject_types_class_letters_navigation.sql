-- =============================================================================
-- V127: New navigation entry points — Questions, Subject Types, Class Letters
-- =============================================================================
-- Stage 2.2, part 2. Adds NEW functionality on top of the V126 reorganization:
-- new screens, screen-permission mappings, navigation items and NavigationTarget
-- entries (entry points only — internal routes are resolved by the frontend
-- routing, not by NavigationTarget).
--
-- CONTENT workspace (CONTENT_STUDIO module):
--   1. QUESTIONS screen -> QUESTION_VIEW permission
--   2. QUESTION_LIST item (sort 6; QUIZ_LIST -> 7, SCENARIO_LIST -> 8)
--
-- ADMIN workspace (DICTIONARIES module, REFERENCE_DATA subgroup):
--   3. REFERENCE_SUBJECT_TYPES screen -> SUBJECT_TYPE_VIEW; SUBJECT_TYPES item
--      (sort 2, gap left by V126)
--   4. REFERENCE_CLASS_LETTERS screen -> CLASS_LETTER_VIEW; CLASS_LETTERS item
--      (sort 6, gap left by V126)
--
-- ARCHITECTURAL COMPLIANCE
--   ✓ NavigationTarget additions are real tree entry points only (QUESTIONS,
--     REFERENCE_SUBJECT_TYPES, REFERENCE_CLASS_LETTERS — mirrored in the enum
--     as a code change accompanying this migration)
--   ✓ Every new screen has exactly one VIEW permission (ScreenPermissionFilter)
--   ✓ Idempotent (ON CONFLICT / WHERE NOT EXISTS)
-- =============================================================================

-- =============================================================================
-- 1. Register new screens
-- =============================================================================
INSERT INTO screens (code, title_key, is_system)
VALUES ('QUESTIONS', 'screen.questions', TRUE),
       ('REFERENCE_SUBJECT_TYPES', 'screen.reference_subject_types', TRUE),
       ('REFERENCE_CLASS_LETTERS', 'screen.reference_class_letters', TRUE)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Link screens to permissions
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'QUESTIONS'
  AND p.code = 'QUESTION_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SUBJECT_TYPES'
  AND p.code = 'SUBJECT_TYPE_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_CLASS_LETTERS'
  AND p.code = 'CLASS_LETTER_VIEW'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. CONTENT: QUESTION_LIST item (renumber QUIZ_LIST / SCENARIO_LIST)
-- =============================================================================
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              workspace, visible, enabled)
SELECT 'QUESTION_LIST',
       'navigation.questionList',
       'question_answer', 'MENU',
       6, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'QUESTIONS'),
       (SELECT id FROM navigation_module WHERE code = 'CONTENT_STUDIO'),
       'CONTENT', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'QUESTION_LIST' AND workspace = 'CONTENT'
);

UPDATE navigation_items
SET sort_order = 7, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'QUIZ_LIST';

UPDATE navigation_items
SET sort_order = 8, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'SCENARIO_LIST';

-- =============================================================================
-- 4. ADMIN: SUBJECT_TYPES and CLASS_LETTERS items in REFERENCE_DATA subgroup
-- =============================================================================
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'SUBJECT_TYPES',
       'navigation.subjectTypes',
       'category', 'MENU',
       2, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'REFERENCE_SUBJECT_TYPES'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'SUBJECT_TYPES' AND workspace = 'ADMIN'
);

INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'CLASS_LETTERS',
       'navigation.classLetters',
       'sort', 'MENU',
       6, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'REFERENCE_CLASS_LETTERS'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'CLASS_LETTERS' AND workspace = 'ADMIN'
);

-- =============================================================================
-- 5. i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- Screen titles
    ('screen.questions', 'EN', 'Questions', NOW(), NOW()),
    ('screen.questions', 'RU', 'Вопросы', NOW(), NOW()),
    ('screen.reference_subject_types', 'EN', 'Subject Types', NOW(), NOW()),
    ('screen.reference_subject_types', 'RU', 'Типы предметов', NOW(), NOW()),
    ('screen.reference_class_letters', 'EN', 'Class Letters', NOW(), NOW()),
    ('screen.reference_class_letters', 'RU', 'Литеры классов', NOW(), NOW()),
    -- Navigation item titles
    ('navigation.questionList', 'EN', 'Questions', NOW(), NOW()),
    ('navigation.questionList', 'RU', 'Вопросы', NOW(), NOW()),
    ('navigation.subjectTypes', 'EN', 'Subject Types', NOW(), NOW()),
    ('navigation.subjectTypes', 'RU', 'Типы предметов', NOW(), NOW()),
    ('navigation.classLetters', 'EN', 'Class Letters', NOW(), NOW()),
    ('navigation.classLetters', 'RU', 'Литеры классов', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 6. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
