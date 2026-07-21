-- =============================================================================
-- V69: Seed default Learning Areas
-- =============================================================================

INSERT INTO learning_area (code, name, name_key, icon, color, sort_order, is_active, created_by, updated_by)
VALUES
    ('stem',        'STEM',        'learning.area.stem.name',        'science',  '#4CAF50', 10, true, 0, 0),
    ('humanities',  'Humanities',  'learning.area.humanities.name',  'menu-book','#FF9800', 20, true, 0, 0),
    ('languages',   'Languages',   'learning.area.languages.name',   'language', '#2196F3', 30, true, 0, 0),
    ('arts',        'Arts',        'learning.area.arts.name',        'palette',  '#E91E63', 40, true, 0, 0),
    ('sports',      'Sports',      'learning.area.sports.name',      'sports',   '#009688', 50, true, 0, 0),
    ('business',    'Business',    'learning.area.business.name',    'business', '#607D8B', 60, true, 0, 0),
    ('technology',  'Technology',  'learning.area.technology.name',  'computer', '#3F51B5', 70, true, 0, 0)
ON CONFLICT (code) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('learning.area.stem.name',       'EN', 'STEM',        NOW(), NOW()),
    ('learning.area.humanities.name', 'EN', 'Humanities',  NOW(), NOW()),
    ('learning.area.languages.name',  'EN', 'Languages',   NOW(), NOW()),
    ('learning.area.arts.name',       'EN', 'Arts',        NOW(), NOW()),
    ('learning.area.sports.name',     'EN', 'Sports',      NOW(), NOW()),
    ('learning.area.business.name',   'EN', 'Business',    NOW(), NOW()),
    ('learning.area.technology.name', 'EN', 'Technology',  NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
