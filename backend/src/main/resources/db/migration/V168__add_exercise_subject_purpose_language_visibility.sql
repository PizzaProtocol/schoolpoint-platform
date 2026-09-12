-- =============================================================================
-- V168: Exercise Library — add subject, purpose, language, visibility_scope
-- =============================================================================
-- Adds denormalized subject_id and new metadata columns to exercise table.
--
-- Columns:
--   subject_id        — FK to subject_dictionary (denormalized from topic → PGS → subject)
--   purpose           — optional exercise purpose descriptor
--   language          — optional exercise language descriptor
--   visibility_scope  — access scope (PRIVATE, CLASS, SCHOOL, PUBLIC, RESTRICTED)
--
-- subject_id is initially NULLABLE. A backfill migration (V172) will populate it
-- from the existing topic → program_grade_subject → subject chain.
-- NOT NULL constraint will be added in a separate migration after backfill verification.
-- =============================================================================

-- 1. Add subject_id (nullable initially)
ALTER TABLE exercise
    ADD COLUMN subject_id BIGINT;

ALTER TABLE exercise
    ADD CONSTRAINT fk_exercise_subject
    FOREIGN KEY (subject_id)
    REFERENCES subject_dictionary(id);

CREATE INDEX idx_exercise_subject
    ON exercise(subject_id);

-- 2. Add purpose (nullable, optional metadata)
ALTER TABLE exercise
    ADD COLUMN purpose VARCHAR(50);

-- 3. Add language (nullable, optional metadata)
ALTER TABLE exercise
    ADD COLUMN language VARCHAR(20);

-- 4. Add visibility_scope (NOT NULL with default for backward compatibility)
ALTER TABLE exercise
    ADD COLUMN visibility_scope VARCHAR(30) NOT NULL DEFAULT 'PRIVATE';

-- Comments
COMMENT ON COLUMN exercise.subject_id IS
    'Denormalized FK to subject_dictionary — sourced from topic → PGS → subject chain.';

COMMENT ON COLUMN exercise.purpose IS
    'Optional exercise purpose descriptor (e.g. assessment, practice, review).';

COMMENT ON COLUMN exercise.language IS
    'Optional exercise language descriptor (e.g. ru, en).';

COMMENT ON COLUMN exercise.visibility_scope IS
    'Access scope enum: PRIVATE, CLASS, SCHOOL, PUBLIC, RESTRICTED. Default PRIVATE.';
