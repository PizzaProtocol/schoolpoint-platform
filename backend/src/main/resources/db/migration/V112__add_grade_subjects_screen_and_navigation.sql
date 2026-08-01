-- =============================================================
-- V112: Add Grade Subjects screen + navigation item
-- =============================================================
-- Adds REFERENCE_GRADE_SUBJECTS to navigation for admin users
-- with the CURRICULUM_GRADE_SUBJECT_VIEW permission.
-- =============================================================

-- =============================================================================
-- 1. Insert screen
-- =============================================================================
INSERT INTO screens (code, title_key, is_system)
VALUES ('REFERENCE_GRADE_SUBJECTS', 'screen.reference_grade_subjects', TRUE)
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Link screen to existing CURRICULUM_GRADE_SUBJECT_VIEW permission
-- =============================================================================
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id FROM screens s, permissions p
WHERE s.code = 'REFERENCE_GRADE_SUBJECTS' AND p.code = 'CURRICULUM_GRADE_SUBJECT_VIEW'
ON CONFLICT (screen_id, permission_id) DO NOTHING;

-- =============================================================================
-- 3. Insert navigation item under DICTIONARIES module
-- =============================================================================
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, sort_order, default_state, screen_id, module_id, workspace, visible, enabled)
SELECT 'REFERENCE_GRADE_SUBJECTS',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'navigation.gradeSubjects', 'book', 'MENU',
       6, 'VISIBLE',
       (SELECT id FROM screens WHERE code = 'REFERENCE_GRADE_SUBJECTS'),
       (SELECT id FROM navigation_module WHERE code = 'DICTIONARIES'),
       'ADMIN', true, true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'REFERENCE_GRADE_SUBJECTS');

-- =============================================================================
-- 4. i18n translations (EN + RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('navigation.gradeSubjects', 'EN', 'Grade Subjects', NOW(), NOW()),
    ('navigation.gradeSubjects', 'RU', 'Предметы по классам', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- 5. Bump navigation version so clients refresh their tree
-- =============================================================================
UPDATE navigation_version SET version = version + 1, updated_at = NOW();
