-- V101: Fix Topic partial unique indexes — add is_deleted = false filter
-- V100 created indexes without the soft-delete filter; this fixes them to match V96 pattern.

-- 1. Drop indexes created by V100 (without soft-delete filter)
DROP INDEX IF EXISTS uk_topic_curriculum_code;
DROP INDEX IF EXISTS uk_topic_curriculum_sort;

-- 2. Re-create with is_deleted = false filter (matching V96 pattern)
CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_curriculum_code_active
    ON topic(curriculum_id, code)
    WHERE curriculum_id IS NOT NULL AND is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_curriculum_sort_active
    ON topic(curriculum_id, sort_order)
    WHERE curriculum_id IS NOT NULL AND is_deleted = false;
