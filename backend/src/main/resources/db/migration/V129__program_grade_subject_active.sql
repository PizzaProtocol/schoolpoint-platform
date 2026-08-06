-- =============================================================================
-- V129: ProgramGradeSubject — active flag
-- =============================================================================
-- ProgramGradeSubject is the single source of truth for the composition of
-- subjects within a ProgramGrade (Program → ProgramGrade → ProgramGradeSubject).
--
-- This migration adds the `is_active` flag so an administrator can temporarily
-- deactivate a subject inside a program grade without removing it (and without
-- losing its curriculum).
--
-- CHANGES
--   1. ALTER TABLE program_grade_subject ADD COLUMN is_active
--   2. Lookup indexes for grade-scoped and subject-scoped queries
-- =============================================================================

ALTER TABLE program_grade_subject
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- Lookup: subjects of a grade (active or not) with ordering
CREATE INDEX idx_program_grade_subject_active
    ON program_grade_subject (program_grade_id, is_active);

CREATE INDEX idx_program_grade_subject_subject
    ON program_grade_subject (subject_id, is_deleted);

COMMENT ON COLUMN program_grade_subject.is_active IS
    'Whether the subject is active within its program grade (ProgramGrade).';
