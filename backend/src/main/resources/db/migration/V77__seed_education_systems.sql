-- =============================================================================
-- V77: Seed education systems, migrate existing data, add RUSSIA learning areas
-- =============================================================================

-- =============================================================================
-- 1. Insert education systems
-- =============================================================================
INSERT INTO education_system (id, code, name, description, created_by, updated_by)
VALUES
    (1, 'RUSSIA',       'Россия',         'Российская образовательная система',  0, 0),
    (2, 'KAZAKHSTAN',   'Казахстан',      'Образовательная система Казахстана',  0, 0),
    (3, 'ROMANIA',      'România',        'Sistemul de învățământ din România',  0, 0),
    (4, 'INTERNATIONAL','International',  'International education system',      0, 0),
    (5, 'IB',           'IB',             'International Baccalaureate',         0, 0),
    (6, 'CAMBRIDGE',    'Cambridge',      'Cambridge International Education',   0, 0)
ON CONFLICT (id) DO NOTHING;

SELECT setval('education_system_id_seq', (SELECT COALESCE(MAX(id), 1) FROM education_system), true);

-- =============================================================================
-- 2. Migrate existing learning_area records to RUSSIA
-- =============================================================================
UPDATE learning_area
SET education_system_id = (SELECT id FROM education_system WHERE code = 'RUSSIA')
WHERE education_system_id IS NULL;

ALTER TABLE learning_area
    ALTER COLUMN education_system_id SET NOT NULL;

-- =============================================================================
-- 3. Migrate existing subject_type records to RUSSIA
-- =============================================================================
UPDATE subject_type
SET education_system_id = (SELECT id FROM education_system WHERE code = 'RUSSIA')
WHERE education_system_id IS NULL;

ALTER TABLE subject_type
    ALTER COLUMN education_system_id SET NOT NULL;

-- =============================================================================
-- 4. Seed learning areas for RUSSIA
-- =============================================================================
-- (existing STEM/Humanities/Languages/Arts/Sports/Business/Technology from V69
--  are already migrated to RUSSIA via the UPDATE above, so the following
--  INSERT uses ON CONFLICT to ensure the full RUSSIA-specific set.)
INSERT INTO learning_area (code, name, name_key, description_key, icon, color, sort_order, is_active, created_by, updated_by, education_system_id)
SELECT v.*, es.id
FROM education_system es
CROSS JOIN (VALUES
    ('mathematics',      'Математика',              'learning.area.mathematics.name',     'learning.area.mathematics.description',      'calculate',  '#E53935', 10, true, 0, 0),
    ('russian-language',  'Русский язык и литература', 'learning.area.russian_language.name', 'learning.area.russian_language.description', 'book',       '#5E35B1', 20, true, 0, 0),
    ('natural-sciences',  'Естественные науки',         'learning.area.natural_sciences.name', 'learning.area.natural_sciences.description', 'science',    '#43A047', 30, true, 0, 0),
    ('art',              'Искусство',                 'learning.area.art.name',             'learning.area.art.description',              'palette',    '#FB8C00', 40, true, 0, 0),
    ('sport',            'Спорт',                     'learning.area.sport.name',           'learning.area.sport.description',            'sports',     '#00ACC1', 50, true, 0, 0),
    ('technology',       'Технология',                'learning.area.technology.name',      'learning.area.technology.description',       'computer',   '#6D4C41', 60, true, 0, 0)
) AS v(code, name, name_key, description_key, icon, color, sort_order, is_active, created_by, updated_by)
WHERE es.code = 'RUSSIA'
  AND NOT EXISTS (SELECT 1 FROM learning_area la WHERE la.code = v.code);

-- =============================================================================
-- 5. Seed subject types for RUSSIA
-- =============================================================================
INSERT INTO subject_type (code, name, name_key, sort_order, is_active, created_by, updated_by, education_system_id)
SELECT 'GENERAL', 'Общий', 'subject.type.general.name',
       COALESCE((SELECT MAX(sort_order) FROM subject_type) + 1, 1),
       true, 0, 0, id
FROM education_system
WHERE code = 'RUSSIA'
  AND NOT EXISTS (SELECT 1 FROM subject_type WHERE code = 'GENERAL');

-- =============================================================================
-- 6. i18n translations
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- Learning areas (RUSSIA)
    ('learning.area.mathematics.name',       'RU', 'Математика',              NOW(), NOW()),
    ('learning.area.mathematics.description', 'RU', 'Математика и информатика', NOW(), NOW()),
    ('learning.area.russian_language.name',       'RU', 'Русский язык и литература',  NOW(), NOW()),
    ('learning.area.russian_language.description', 'RU', 'Русский язык, литература и родные языки', NOW(), NOW()),
    ('learning.area.natural_sciences.name',        'RU', 'Естественные науки',         NOW(), NOW()),
    ('learning.area.natural_sciences.description',  'RU', 'Естественнонаучные предметы', NOW(), NOW()),
    ('learning.area.art.name',              'RU', 'Искусство',               NOW(), NOW()),
    ('learning.area.art.description',        'RU', 'Изобразительное искусство и музыка', NOW(), NOW()),
    ('learning.area.sport.name',             'RU', 'Спорт',                   NOW(), NOW()),
    ('learning.area.sport.description',       'RU', 'Физическая культура и спорт',  NOW(), NOW()),
    ('learning.area.technology.name',        'RU', 'Технология',              NOW(), NOW()),
    ('learning.area.technology.description',  'RU', 'Технология и труд',       NOW(), NOW()),

    -- Subject types (RUSSIA)
    ('subject.type.general.name', 'RU', 'Общий', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
