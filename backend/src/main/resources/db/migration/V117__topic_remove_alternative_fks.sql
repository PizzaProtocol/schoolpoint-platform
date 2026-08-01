-- =============================================================
-- V117: Topic — remove alternative FKs
-- =============================================================
-- Removes: grade_subject_id, program_grade_subject_id
-- Topic now has single path: curriculum_id (NOT NULL)
-- =============================================================

-- 1. Drop legacy FK constraints
ALTER TABLE topic DROP CONSTRAINT IF EXISTS fk_t_grade_subject;
ALTER TABLE topic DROP CONSTRAINT IF EXISTS fk_topic_program_grade_subject;

-- 2. Drop legacy indexes
DROP INDEX IF EXISTS idx_topic_program_grade_subject;

-- 3. Drop legacy columns
ALTER TABLE topic DROP COLUMN grade_subject_id;
ALTER TABLE topic DROP COLUMN program_grade_subject_id;

-- 4. Update current_version to start from 1 (not 0)
UPDATE topic SET current_version = 1 WHERE current_version = 0;

-- 5. Update unique indexes (remove IS NOT NULL condition since curriculum_id is now NOT NULL)
DROP INDEX IF EXISTS uq_topic_curriculum_code_active;
DROP INDEX IF EXISTS uq_topic_curriculum_sort_active;

CREATE UNIQUE INDEX uq_topic_curriculum_code_active
    ON topic(curriculum_id, code)
    WHERE code IS NOT NULL AND is_deleted = false;

CREATE UNIQUE INDEX uq_topic_curriculum_sort_active
    ON topic(curriculum_id, sort_order)
    WHERE is_deleted = false;
