-- V100: Refactor Topic — add curriculum relationship, visibility, status, estimated hours
-- Phase 1: add nullable curriculum_id, new columns; keep grade_subject_id for backward compatibility

-- 1. Drop old FK on grade_subject_id (being replaced by curriculum_id in Phase 1)
ALTER TABLE topic DROP CONSTRAINT IF EXISTS fk_t_grade_subject;
--    Make grade_subject_id nullable (Phase 1 — column preserved for backward compat)
ALTER TABLE topic ALTER COLUMN grade_subject_id DROP NOT NULL;

-- 2. Add curriculum_id (nullable, Phase 1)
ALTER TABLE topic ADD COLUMN curriculum_id BIGINT;
ALTER TABLE topic ADD CONSTRAINT fk_topic_curriculum
    FOREIGN KEY (curriculum_id) REFERENCES curriculum(id);

-- 3. Add visibility_scope
ALTER TABLE topic ADD COLUMN visibility_scope VARCHAR(30) NOT NULL DEFAULT 'PRIVATE';

-- 4. Rename estimated_duration -> estimated_hours (if column exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'topic' AND column_name = 'estimated_duration') THEN
        ALTER TABLE topic RENAME COLUMN estimated_duration TO estimated_hours;
    END IF;
END $$;

-- 5. Drop old partial unique index from V96 (moved from grade_subject_id to curriculum_id)
DROP INDEX IF EXISTS uq_topic_grade_subject_code_active;

-- 6. Drop old unique constraints (replaced by partial indexes with soft-delete filter)
ALTER TABLE topic DROP CONSTRAINT IF EXISTS uk_topic_grade_subject_code;
ALTER TABLE topic DROP CONSTRAINT IF EXISTS uk_topic_grade_subject_sort;

-- 7. Create new partial unique indexes on curriculum_id with soft-delete filter
--    Matches the pattern established in V96: WHERE is_deleted = false
CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_curriculum_code_active
    ON topic(curriculum_id, code)
    WHERE curriculum_id IS NOT NULL AND is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_curriculum_sort_active
    ON topic(curriculum_id, sort_order)
    WHERE curriculum_id IS NOT NULL AND is_deleted = false;
