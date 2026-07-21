-- =============================================================================
-- V17: Add i18n keys to permissions table
-- =============================================================================
-- Adds name_key and description_key columns to the permissions table.
-- Existing name/description values are kept for backward compatibility
-- and will be removed in a later migration after full adoption.
-- =============================================================================

ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS description_key VARCHAR(255);

-- Generate keys from the permission code: permission.<lowercase_code>.name
UPDATE permissions
SET name_key = 'permission.' || LOWER(code) || '.name',
    description_key = 'permission.' || LOWER(code) || '.description';

-- Seed i18n_translations with existing English values
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT p.name_key, 'EN', p.name, NOW(), NOW()
FROM permissions p
WHERE p.name_key IS NOT NULL
ON CONFLICT (translation_key, language) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
SELECT p.description_key, 'EN', p.description, NOW(), NOW()
FROM permissions p
WHERE p.description_key IS NOT NULL
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE permissions
    ALTER COLUMN name_key SET NOT NULL,
    ALTER COLUMN description_key SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_permissions_name_key ON permissions(name_key);
CREATE INDEX IF NOT EXISTS idx_permissions_description_key ON permissions(description_key);
