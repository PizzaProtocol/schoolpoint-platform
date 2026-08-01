-- =============================================================
-- V114: Curriculum — add program_grade_subject_id FK
-- =============================================================
-- Phase 1 of linear chain migration:
--   Curriculum now points to ProgramGradeSubject
--   instead of GradeSubject.
-- =============================================================

-- 1. Add new column (nullable for migration)
ALTER TABLE curriculum
    ADD COLUMN program_grade_subject_id BIGINT;

-- 2. Add FK constraint
ALTER TABLE curriculum
    ADD CONSTRAINT fk_curriculum_pgs
        FOREIGN KEY (program_grade_subject_id)
        REFERENCES program_grade_subject(id);

-- 3. Add index for performance
CREATE INDEX idx_curriculum_pgs
    ON curriculum(program_grade_subject_id);
