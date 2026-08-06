-- =============================================================================
-- V130: Topic — direct FK to ProgramGradeSubject
-- =============================================================================
-- New domain model removes the intermediate Curriculum layer between
-- ProgramGradeSubject and Topic. Topic will reference ProgramGradeSubject
-- directly:
--
--   OLD: Program → ProgramGrade → ProgramGradeSubject → Curriculum → Topic
--   NEW: Program → ProgramGrade → ProgramGradeSubject → Topic
--
-- This migration ADDS the new column and backfills data through the existing
-- curriculum chain. The old curriculum_id column is NOT removed — existing
-- Java code still depends on it. It will be dropped in a later migration
-- after the Java code is updated.
--
-- CHANGES
--   1. ADD COLUMN program_grade_subject_id to topic
--   2. BACKFILL from topic → curriculum → program_grade_subject
--   3. SET NOT NULL (after backfill)
--   4. ADD FK constraint
--   5. ADD index for join performance
--   6. ADD partial unique index (topic code uniqueness within PGS)
-- =============================================================================

-- -------------------------------------------------------------
-- 1. Pre-flight: verify all active topics have a curriculum
--    (V121 already enforced this, but guard again)
-- -------------------------------------------------------------
DO $$
DECLARE
    orphan_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM topic
    WHERE curriculum_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'V130 failed: % active topic(s) have no curriculum — cannot backfill program_grade_subject_id', orphan_count;
    END IF;
END $$;

-- -------------------------------------------------------------
-- 2. Add new column (nullable initially for safe backfill)
-- -------------------------------------------------------------
ALTER TABLE topic
    ADD COLUMN program_grade_subject_id BIGINT;

-- -------------------------------------------------------------
-- 3. Backfill: topic.curriculum_id → curriculum.program_grade_subject_id
-- -------------------------------------------------------------
UPDATE topic t
SET program_grade_subject_id = c.program_grade_subject_id
FROM curriculum c
WHERE t.curriculum_id = c.id
  AND t.program_grade_subject_id IS NULL;

-- -------------------------------------------------------------
-- 4. Post-backfill guard: verify no NULLs remain for active topics
-- -------------------------------------------------------------
DO $$
DECLARE
    orphan_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM topic
    WHERE program_grade_subject_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'V130 failed: % active topic(s) could not be mapped to program_grade_subject', orphan_count;
    END IF;
END $$;

-- -------------------------------------------------------------
-- 5. Make NOT NULL (safe after guard above)
-- -------------------------------------------------------------
ALTER TABLE topic
    ALTER COLUMN program_grade_subject_id SET NOT NULL;

-- -------------------------------------------------------------
-- 6. Foreign key constraint
-- -------------------------------------------------------------
ALTER TABLE topic
    ADD CONSTRAINT fk_topic_program_grade_subject_direct
    FOREIGN KEY (program_grade_subject_id)
    REFERENCES program_grade_subject(id);

-- -------------------------------------------------------------
-- 7. Index for join performance (topic ← program_grade_subject)
-- -------------------------------------------------------------
CREATE INDEX idx_topic_program_grade_subject_direct
    ON topic(program_grade_subject_id);

-- -------------------------------------------------------------
-- 8. Partial unique index: topic code must be unique within PGS
--    Pattern matches existing uq_topic_curriculum_code_active
-- -------------------------------------------------------------
CREATE UNIQUE INDEX uq_topic_pgs_code_active
    ON topic(program_grade_subject_id, code)
    WHERE code IS NOT NULL AND is_deleted = false;

-- -------------------------------------------------------------
-- 9. Comments
-- -------------------------------------------------------------
COMMENT ON COLUMN topic.program_grade_subject_id IS
    'Direct FK to ProgramGradeSubject — replaces intermediate Curriculum layer (V130).';

COMMENT ON INDEX uq_topic_pgs_code_active IS
    'Topic code must be unique within a ProgramGradeSubject (for non-deleted topics).';
