-- U229: Rollback of V229 - remove target_lessons_count column from topics table.
-- Only for manual rollback in Flyway Community (U-files are ignored by Flyway).

ALTER TABLE topic
    DROP CONSTRAINT IF EXISTS chk_topics_target_lessons_count_range;

ALTER TABLE topic
    DROP COLUMN IF EXISTS target_lessons_count;
