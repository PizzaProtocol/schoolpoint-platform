-- =============================================================
-- V120: Activity — add sort_order unique index
-- =============================================================
-- Ensures sort_order is unique within lesson
-- =============================================================

CREATE UNIQUE INDEX uq_activity_lesson_sort_active
    ON activity(lesson_id, sort_order)
    WHERE is_deleted = false;
