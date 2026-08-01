-- =============================================================
-- V118: Lesson — remove chapter_id
-- =============================================================
-- Lesson now has single path: topic_id (NOT NULL)
-- =============================================================

-- 1. Drop legacy FK constraint
ALTER TABLE lesson DROP CONSTRAINT IF EXISTS fk_l_chapter;

-- 2. Drop legacy unique constraints
ALTER TABLE lesson DROP CONSTRAINT IF EXISTS uk_lesson_chapter_code;
ALTER TABLE lesson DROP CONSTRAINT IF EXISTS uk_lesson_chapter_sort;

-- 3. Drop legacy column
ALTER TABLE lesson DROP COLUMN chapter_id;

-- 4. Update current_version to start from 1 (not 0)
UPDATE lesson SET current_version = 1 WHERE current_version = 0;

-- 5. Create sort_order unique index
CREATE UNIQUE INDEX uq_lesson_topic_sort_active
    ON lesson(topic_id, sort_order)
    WHERE is_deleted = false;
