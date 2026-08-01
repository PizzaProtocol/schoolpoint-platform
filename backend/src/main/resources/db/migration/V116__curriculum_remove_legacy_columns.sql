-- =============================================================
-- V116: Curriculum — remove legacy columns and update indexes
-- =============================================================
-- Removes: grade_subject_id, grade_level_id, subject_id, grade_level
-- Updates unique index to use program_grade_subject_id
-- =============================================================

-- 1. Drop legacy FK constraints
ALTER TABLE curriculum DROP CONSTRAINT IF EXISTS fk_c_grade_subject;
ALTER TABLE curriculum DROP CONSTRAINT IF EXISTS fk_c_grade_level;
ALTER TABLE curriculum DROP CONSTRAINT IF EXISTS fk_cu_subject;

-- 2. Drop legacy indexes
DROP INDEX IF EXISTS idx_curriculum_grade_level;
DROP INDEX IF EXISTS idx_curriculum_subject;

-- 3. Drop legacy unique index
DROP INDEX IF EXISTS uq_curriculum_grade_subject_grade_level_active;

-- 4. Drop legacy columns
ALTER TABLE curriculum DROP COLUMN grade_subject_id;
ALTER TABLE curriculum DROP COLUMN grade_level_id;
ALTER TABLE curriculum DROP COLUMN subject_id;
ALTER TABLE curriculum DROP COLUMN grade_level;

-- 5. Make program_grade_subject_id NOT NULL
ALTER TABLE curriculum
    ALTER COLUMN program_grade_subject_id SET NOT NULL;

-- 6. Create new unique index (sort_order unique within PGS)
CREATE UNIQUE INDEX uq_curriculum_pgs_sort_active
    ON curriculum(program_grade_subject_id, sort_order)
    WHERE is_deleted = false;

-- 7. Drop legacy unique constraint (grade_level_id, subject_id)
ALTER TABLE curriculum DROP CONSTRAINT IF EXISTS uk_curriculum_grade_subject;
