-- =============================================================================
-- V74: Add RU translations and descriptions for Learning Areas
-- =============================================================================
-- Previously (V69) only EN names were seeded.
-- This migration adds:
--   1. RU translations for all learning area names
--   2. EN and RU descriptions for all standard learning areas
--   3. Updates description_key on existing rows
-- =============================================================================

-- 1. RU translations for learning area names
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('learning.area.stem.name',       'RU', 'Естественные науки и технологии', NOW(), NOW()),
    ('learning.area.humanities.name', 'RU', 'Гуманитарные науки',              NOW(), NOW()),
    ('learning.area.languages.name',  'RU', 'Иностранные языки',               NOW(), NOW()),
    ('learning.area.arts.name',       'RU', 'Искусство',                       NOW(), NOW()),
    ('learning.area.sports.name',     'RU', 'Физическая культура и спорт',     NOW(), NOW()),
    ('learning.area.business.name',   'RU', 'Бизнес и экономика',              NOW(), NOW()),
    ('learning.area.technology.name', 'RU', 'Технологии и информатика',        NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- 2. Description translations (EN + RU)
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    -- STEM
    ('learning.area.stem.description', 'EN', 'Science, Technology, Engineering and Mathematics — ' ||
                                             'subjects that develop analytical thinking, research skills, ' ||
                                             'and technical competencies.',
     NOW(), NOW()),
    ('learning.area.stem.description', 'RU', 'Естественные науки, технологии, инженерия и математика — ' ||
                                             'предметы, развивающие аналитическое мышление, исследовательские ' ||
                                             'навыки и технические компетенции.',
     NOW(), NOW()),

    -- Humanities
    ('learning.area.humanities.description', 'EN', 'Subjects related to history, literature, social studies ' ||
                                                    'and culture — developing critical thinking, communication ' ||
                                                    'skills and understanding of society.',
     NOW(), NOW()),
    ('learning.area.humanities.description', 'RU', 'Предметы, связанные с историей, литературой, ' ||
                                                    'обществознанием и культурой — развивающие критическое ' ||
                                                    'мышление, коммуникативные навыки и понимание общества.',
     NOW(), NOW()),

    -- Languages
    ('learning.area.languages.description', 'EN', 'Study of foreign languages and linguistics — developing ' ||
                                                   'multilingual communication skills and cultural awareness.',
     NOW(), NOW()),
    ('learning.area.languages.description', 'RU', 'Изучение иностранных языков и лингвистики — развитие ' ||
                                                   'навыков многоязычного общения и межкультурной коммуникации.',
     NOW(), NOW()),

    -- Arts
    ('learning.area.arts.description', 'EN', 'Visual arts, music, theatre and creative disciplines — ' ||
                                              'developing aesthetic perception, creative expression ' ||
                                              'and artistic skills.',
     NOW(), NOW()),
    ('learning.area.arts.description', 'RU', 'Изобразительное искусство, музыка, театр и творческие ' ||
                                              'дисциплины — развитие эстетического восприятия, творческого ' ||
                                              'самовыражения и художественных навыков.',
     NOW(), NOW()),

    -- Sports
    ('learning.area.sports.description', 'EN', 'Physical education, sports and health — developing physical ' ||
                                                'fitness, teamwork, leadership and healthy lifestyle habits.',
     NOW(), NOW()),
    ('learning.area.sports.description', 'RU', 'Физическая культура, спорт и здоровье — развитие физической ' ||
                                                'формы, командной работы, лидерских качеств и привычек ' ||
                                                'здорового образа жизни.',
     NOW(), NOW()),

    -- Business
    ('learning.area.business.description', 'EN', 'Business studies, economics and entrepreneurship — ' ||
                                                   'developing financial literacy, strategic thinking ' ||
                                                   'and enterprise skills.',
     NOW(), NOW()),
    ('learning.area.business.description', 'RU', 'Бизнес, экономика и предпринимательство — развитие ' ||
                                                   'финансовой грамотности, стратегического мышления ' ||
                                                   'и предпринимательских навыков.',
     NOW(), NOW()),

    -- Technology
    ('learning.area.technology.description', 'EN', 'Computer science, digital technologies and IT — ' ||
                                                    'developing programming skills, digital literacy ' ||
                                                    'and computational thinking.',
     NOW(), NOW()),
    ('learning.area.technology.description', 'RU', 'Информатика, цифровые технологии и IT — развитие ' ||
                                                    'навыков программирования, цифровой грамотности ' ||
                                                    'и алгоритмического мышления.',
     NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- 3. Update description_key on existing learning areas
UPDATE learning_area SET description_key = 'learning.area.stem.description'
WHERE code = 'stem' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.humanities.description'
WHERE code = 'humanities' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.languages.description'
WHERE code = 'languages' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.arts.description'
WHERE code = 'arts' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.sports.description'
WHERE code = 'sports' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.business.description'
WHERE code = 'business' AND description_key IS NULL;

UPDATE learning_area SET description_key = 'learning.area.technology.description'
WHERE code = 'technology' AND description_key IS NULL;
