-- =============================================================
-- V97: DROP OLD UNIQUE CONSTRAINTS
-- =============================================================
-- ADR-001: Step 2 of 2.
--
-- Run ONLY after V96 has been verified on staging:
--   1. Partial indexes are in place
--   2. Insert after soft-delete works
--   3. Duplicate insert (without soft-delete) still blocked
--
-- In PostgreSQL, DROP CONSTRAINT automatically cascades to
-- drop the associated unique index.
-- =============================================================

ALTER TABLE grade_subject DROP CONSTRAINT IF EXISTS uk_grade_subject_program_code;
ALTER TABLE grade_subject DROP CONSTRAINT IF EXISTS uk_grade_subject_subject_grade;
ALTER TABLE topic DROP CONSTRAINT IF EXISTS uk_topic_grade_subject_code;
ALTER TABLE lesson DROP CONSTRAINT IF EXISTS uk_lesson_topic_code;
ALTER TABLE activity DROP CONSTRAINT IF EXISTS uk_activity_lesson_code;
ALTER TABLE curriculum DROP CONSTRAINT IF EXISTS uk_curriculum_grade_subject_grade_level;
ALTER TABLE subject_type DROP CONSTRAINT IF EXISTS uk_subject_type_code;
ALTER TABLE learning_area DROP CONSTRAINT IF EXISTS uk_learning_area_code;
ALTER TABLE draft DROP CONSTRAINT IF EXISTS uk_draft_content_type_content_id;
