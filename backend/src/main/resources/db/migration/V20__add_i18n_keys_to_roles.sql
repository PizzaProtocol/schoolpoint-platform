-- =============================================================================
-- V20: Add i18n keys to roles table
-- =============================================================================
ALTER TABLE roles
    ADD COLUMN IF NOT EXISTS name_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS description_key VARCHAR(255);

UPDATE roles
SET name_key = 'role.' || LOWER(code) || '.name',
    description_key = 'role.' || LOWER(code) || '.description';

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at) VALUES
    ('role.system_admin.name', 'EN', 'System Administrator', NOW(), NOW()),
    ('role.system_admin.description', 'EN', 'Full access to all system functions and settings', NOW(), NOW()),
    ('role.administrator.name', 'EN', 'Administrator', NOW(), NOW()),
    ('role.administrator.description', 'EN', 'Administrative access to school management', NOW(), NOW()),
    ('role.content_manager.name', 'EN', 'Content Manager', NOW(), NOW()),
    ('role.content_manager.description', 'EN', 'Manage educational content and curriculum', NOW(), NOW()),
    ('role.teacher.name', 'EN', 'Teacher', NOW(), NOW()),
    ('role.teacher.description', 'EN', 'Create and manage classes, grades, and educational content', NOW(), NOW()),
    ('role.student.name', 'EN', 'Student', NOW(), NOW()),
    ('role.student.description', 'EN', 'Access learning materials and view grades', NOW(), NOW()),
    ('role.parent.name', 'EN', 'Parent', NOW(), NOW()),
    ('role.parent.description', 'EN', 'Monitor child academic progress and school communications', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

ALTER TABLE roles
    ALTER COLUMN name_key SET NOT NULL,
    ALTER COLUMN description_key SET NOT NULL;
