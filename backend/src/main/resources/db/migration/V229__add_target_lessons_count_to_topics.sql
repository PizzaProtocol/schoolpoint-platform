-- =============================================================================
-- V229: Add target_lessons_count column to topics table
-- =============================================================================
-- PURPOSE
--   Add a nullable target_lessons_count column to the topics table.
--   The column specifies the target number of lessons for a topic.
--   Existing rows get NULL in the new column.
--
-- CONSTRAINT
--   A CHECK constraint ensures the value is either NULL or between 1 and 50.
--

-- 1. Add nullable target_lessons_count column
ALTER TABLE topic
    ADD COLUMN IF NOT EXISTS target_lessons_count INT NULL;

-- 2. Add CHECK constraint: NULL or 1 <= target_lessons_count <= 50
ALTER TABLE topic
    ADD CONSTRAINT chk_topics_target_lessons_count_range
        CHECK (target_lessons_count IS NULL OR (target_lessons_count >= 1 AND target_lessons_count <= 50));
