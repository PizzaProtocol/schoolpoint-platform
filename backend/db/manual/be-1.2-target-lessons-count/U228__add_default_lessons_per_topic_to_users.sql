-- U228: Rollback of V228 - remove default_lessons_per_topic column from users table.
-- Only for manual rollback in Flyway Community (U-files are ignored by Flyway).

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS chk_users_default_lessons_per_topic_range;

ALTER TABLE users
    DROP COLUMN IF EXISTS default_lessons_per_topic;
