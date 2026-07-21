-- =============================================================================
-- V21: Add i18n keys to achievements table
-- =============================================================================
ALTER TABLE achievements
    ADD COLUMN IF NOT EXISTS title_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS description_key VARCHAR(255);

UPDATE achievements
SET title_key = 'achievement.' || LOWER(code) || '.title',
    description_key = 'achievement.' || LOWER(code) || '.description';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT title_key, 'EN', title, NOW(), NOW()
FROM achievements
ON CONFLICT (translation_key, language) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT description_key, 'EN', COALESCE(description, ''), NOW(), NOW()
FROM achievements
WHERE description_key IS NOT NULL
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE achievements
    ALTER COLUMN title_key SET NOT NULL;
