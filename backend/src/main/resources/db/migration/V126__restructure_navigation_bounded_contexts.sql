-- =============================================================================
-- V126: Restructure navigation — bounded contexts split (tree reorganization)
-- =============================================================================
-- Stage 2.2, part 1. Reorganizes the EXISTING navigation tree only — no new
-- screens, no NavigationTarget changes (those are V127).
--
-- CONTENT workspace (CONTENT_STUDIO module):
--   1. Deactivate PROGRAM_LIST (Program management moves to Platform
--      Administration / ADMIN workspace)
--   2. Re-enable TOPIC_LIST / LESSON_LIST / EXERCISE_LIST (V122 deactivated
--      them when content was driven through the Programs context)
--   3. Renumber active items: CONTENT_DASHBOARD=1, TOPIC_LIST=2,
--      LESSON_LIST=3, EXERCISE_LIST=4, TOPIC_PROPOSAL_LIST=5, QUIZ_LIST=6,
--      SCENARIO_LIST=7 (QUESTION_LIST will land on 6 in V127, shifting
--      QUIZ_LIST/SCENARIO_LIST to 7/8)
--
-- ADMIN workspace (DICTIONARIES module):
--   The legacy root GROUP "DICTIONARIES" stays ACTIVE as a container.
--   Inside it three subgroups are created (navigation groups, NOT modules):
--     4. ACADEMIC_STRUCTURE (sort 1) — Education Systems (moved) +
--        PROGRAM_LIST (new entry; screen PROGRAMS -> PROGRAM_VIEW, exists
--        since V122; single Programs entry point — details are internal routes)
--     5. REFERENCE_DATA (sort 2) — Subjects, Learning Areas, Grade Levels,
--        Grade Subjects (moved; sort gaps left for V127 additions)
--     6. ORGANIZATIONS (sort 3) — Schools (moved, standalone administrative
--        area, room to grow: Departments/Teachers/Students)
--   7. Fix pre-existing grant gap: CURRICULUM_GRADE_SUBJECT_VIEW was never
--      assigned to ADMINISTRATOR (V112 created the screen, V44/V125 did not
--      grant the VIEW) — the moved REFERENCE_GRADE_SUBJECTS item would stay
--      invisible to its intended audience without it.
--
-- ARCHITECTURAL COMPLIANCE
--   ✓ No new navigation_module (modules = workspace level; groups = menu level)
--   ✓ NavigationTarget untouched (only real entry points; internal routes stay
--     routing-only)
--   ✓ Idempotent (WHERE NOT EXISTS / UPDATE ... WHERE)
--   ✓ Reversible: deactivations only, no deletions
-- =============================================================================

-- =============================================================================
-- CONTENT: 1. Deactivate PROGRAM_LIST
-- =============================================================================
UPDATE navigation_items
SET enabled = false, visible = false, sort_order = 9, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'PROGRAM_LIST';

-- =============================================================================
-- CONTENT: 2. Re-enable legacy sections (restore V95 order)
-- =============================================================================
UPDATE navigation_items
SET enabled = true, visible = true, sort_order = 2, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'TOPIC_LIST';

UPDATE navigation_items
SET enabled = true, visible = true, sort_order = 3, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'LESSON_LIST';

UPDATE navigation_items
SET enabled = true, visible = true, sort_order = 4, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'EXERCISE_LIST';

-- =============================================================================
-- CONTENT: 3. Renumber remaining items
-- =============================================================================
UPDATE navigation_items
SET sort_order = 5, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'TOPIC_PROPOSAL_LIST';

UPDATE navigation_items
SET sort_order = 6, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'QUIZ_LIST';

UPDATE navigation_items
SET sort_order = 7, updated_at = NOW()
WHERE workspace = 'CONTENT' AND code = 'SCENARIO_LIST';

-- =============================================================================
-- ADMIN: 4/5/6. Subgroups under the legacy DICTIONARIES container
-- =============================================================================
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'ACADEMIC_STRUCTURE',
       'navigation.academicStructure',
       'account_balance', 'GROUP',
       1, 'VISIBLE', NULL,
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'DICTIONARIES' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'ACADEMIC_STRUCTURE' AND workspace = 'ADMIN'
);

INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'REFERENCE_DATA',
       'navigation.referenceData',
       'dictionary', 'GROUP',
       2, 'VISIBLE', NULL,
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'DICTIONARIES' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN'
);

INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'ORGANIZATIONS',
       'navigation.organizations',
       'apartment', 'GROUP',
       3, 'VISIBLE', NULL,
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'DICTIONARIES' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'ORGANIZATIONS' AND workspace = 'ADMIN'
);

-- =============================================================================
-- ADMIN: move existing items into the subgroups (keep sort gaps for V127)
-- =============================================================================
UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'ACADEMIC_STRUCTURE' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 1, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'REFERENCE_EDUCATION_SYSTEMS';

UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 1, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'SUBJECTS';

UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 3, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'REFERENCE_LEARNING_AREAS';

UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 4, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'GRADES';

UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'REFERENCE_DATA' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 5, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'REFERENCE_GRADE_SUBJECTS';

UPDATE navigation_items
SET parent_id = (SELECT id FROM navigation_items
                 WHERE code = 'ORGANIZATIONS' AND workspace = 'ADMIN' AND type = 'GROUP'),
    sort_order = 1, updated_at = NOW()
WHERE workspace = 'ADMIN' AND code = 'SCHOOLS';

-- =============================================================================
-- ADMIN: PROGRAM_LIST — single Programs entry point in Platform Administration
-- =============================================================================
INSERT INTO navigation_items (code, title_key, icon, type,
                              sort_order, default_state, screen_id, module_id,
                              parent_id, workspace, visible, enabled)
SELECT 'PROGRAM_LIST',
       'navigation.programList',
       'library_books', 'MENU',
       2, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'PROGRAMS'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       (SELECT id FROM navigation_items
        WHERE code = 'ACADEMIC_STRUCTURE' AND workspace = 'ADMIN' AND type = 'GROUP'),
       'ADMIN', true, true
WHERE NOT EXISTS (
    SELECT 1 FROM navigation_items
    WHERE code = 'PROGRAM_LIST' AND workspace = 'ADMIN'
);

-- =============================================================================
-- ADMIN: fix pre-existing grant gap for REFERENCE_GRADE_SUBJECTS
-- =============================================================================
-- V112 created the REFERENCE_GRADE_SUBJECTS screen "for admin users" and
-- linked it to CURRICULUM_GRADE_SUBJECT_VIEW, but no migration ever assigned
-- that VIEW permission to ADMINISTRATOR (V44 granted only CURRICULUM_VIEW;
-- V125 grants the write set only). The item was therefore invisible to its
-- intended audience since V112. This migration moves it into the new tree,
-- so the missing grant is fixed here as well.
WITH admin_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT ar.id, p.id
FROM admin_role ar
CROSS JOIN permissions p
WHERE p.code = 'CURRICULUM_GRADE_SUBJECT_VIEW'
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = ar.id
      AND rp.permission_id = p.id
);

-- =============================================================================
-- 7. i18n translations for the new subgroups (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('navigation.academicStructure', 'EN', 'Academic Structure', NOW(), NOW()),
    ('navigation.academicStructure', 'RU', 'Академическая структура', NOW(), NOW()),
    ('navigation.referenceData', 'EN', 'Reference Data', NOW(), NOW()),
    ('navigation.referenceData', 'RU', 'Справочники', NOW(), NOW()),
    ('navigation.organizations', 'EN', 'Organizations', NOW(), NOW()),
    ('navigation.organizations', 'RU', 'Организации', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 8. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
