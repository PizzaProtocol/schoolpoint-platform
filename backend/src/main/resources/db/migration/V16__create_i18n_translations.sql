-- =============================================================================
-- V16: Create i18n_translations table
-- =============================================================================
-- Unified localization table for the entire SchoolPoint project.
-- Stores translations for all translatable entities (permissions, roles,
-- achievements, titles, dictionaries, etc.) using a translation_key + language
-- pattern. No entity stores translated text directly; they store keys instead.
-- =============================================================================

CREATE TABLE IF NOT EXISTS i18n_translations (
    id BIGSERIAL PRIMARY KEY,
    translation_key VARCHAR(255) NOT NULL,
    language VARCHAR(8) NOT NULL,
    value TEXT NOT NULL,
    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_i18n_key_language UNIQUE (translation_key, language)
);

CREATE INDEX IF NOT EXISTS idx_i18n_translations_key ON i18n_translations(translation_key);
CREATE INDEX IF NOT EXISTS idx_i18n_translations_language ON i18n_translations(language);
