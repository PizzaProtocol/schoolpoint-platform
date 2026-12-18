-- V228: Add default_lessons_per_topic column to users table.
-- Existing rows get the default value 5.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS default_lessons_per_topic INT NOT NULL DEFAULT 5;

ALTER TABLE users
    ADD CONSTRAINT chk_users_default_lessons_per_topic_range
        CHECK (default_lessons_per_topic >= 1 AND default_lessons_per_topic <= 50);
