-- =============================================================================
-- V22: Add i18n keys to all dictionary/reference tables
-- =============================================================================
-- Applies the same pattern to grade_level, class_letter, grade_scales,
-- grade_values, subject_type, subject, and subject_dictionary.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- grade_level
-- ---------------------------------------------------------------------------
ALTER TABLE grade_level
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE grade_level
SET name_key = 'grade.level.' || LOWER(code) || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM grade_level
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE grade_level
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- class_letter
-- ---------------------------------------------------------------------------
ALTER TABLE class_letter
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE class_letter
SET name_key = 'class.letter.' || LOWER(code) || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM class_letter
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE class_letter
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- grade_scales
-- ---------------------------------------------------------------------------
ALTER TABLE grade_scales
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE grade_scales
SET name_key = 'grade.scale.' || LOWER(code) || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM grade_scales
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE grade_scales
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- grade_values
-- ---------------------------------------------------------------------------
ALTER TABLE grade_values
    ADD COLUMN IF NOT EXISTS label_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS short_label_key VARCHAR(255);

UPDATE grade_values
SET label_key = 'grade.value.' || id || '.label',
    short_label_key = 'grade.value.' || id || '.short_label';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT label_key, 'EN', label, NOW(), NOW()
FROM grade_values
ON CONFLICT (translation_key, language) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT short_label_key, 'EN', COALESCE(short_label, ''), NOW(), NOW()
FROM grade_values
WHERE short_label IS NOT NULL
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE grade_values
    ALTER COLUMN label_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- subject_type
-- ---------------------------------------------------------------------------
ALTER TABLE subject_type
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE subject_type
SET name_key = 'subject.type.' || LOWER(code) || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM subject_type
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE subject_type
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- subject (new dictionary subject)
-- ---------------------------------------------------------------------------
ALTER TABLE subject
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE subject
SET name_key = 'subject.' || id || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM subject
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE subject
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- subject_dictionary (legacy dictionary subject)
-- ---------------------------------------------------------------------------
ALTER TABLE subject_dictionary
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255);

UPDATE subject_dictionary
SET name_key = 'subject.dictionary.' || id || '.name';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM subject_dictionary
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE subject_dictionary
    ALTER COLUMN name_key SET NOT NULL;

-- ---------------------------------------------------------------------------
-- gamification_rewards
-- ---------------------------------------------------------------------------
ALTER TABLE gamification_rewards
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS description_key VARCHAR(255);

UPDATE gamification_rewards
SET name_key = 'gamification.reward.' || LOWER(code) || '.name',
    description_key = 'gamification.reward.' || LOWER(code) || '.description';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT name_key, 'EN', name, NOW(), NOW()
FROM gamification_rewards
ON CONFLICT (translation_key, language) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT description_key, 'EN', COALESCE(description, ''), NOW(), NOW()
FROM gamification_rewards
WHERE description IS NOT NULL
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE gamification_rewards
    ALTER COLUMN name_key SET NOT NULL;
