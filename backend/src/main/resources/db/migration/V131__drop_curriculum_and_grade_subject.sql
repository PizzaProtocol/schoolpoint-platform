-- =============================================================================
-- V131: Drop Curriculum and GradeSubject tables
-- =============================================================================
-- PRECONDITION: Java code must be updated BEFORE running this migration.
--   - Topic.java: curriculum → programGradeSubject
--   - All references to Curriculum entity must be removed
--   - All references to GradeSubject entity must be removed
--
-- This migration removes:
--   1. curriculum table (intermediate layer between PGS and Topic)
--   2. grade_subject table (deprecated, replaced by program_grade_subject)
--   3. Old unique indexes on topic that referenced curriculum_id
--
-- WARNING: This migration is IRREVERSIBLE. Create a backup before running.
-- =============================================================================

-- -------------------------------------------------------------
-- 1. Pre-flight: verify no Java code references curriculum
--    (check for active foreign keys from other tables)
-- -------------------------------------------------------------
DO $$
DECLARE
    ref_count INTEGER;
BEGIN
    -- Check if any table still references curriculum
    SELECT COUNT(*) INTO ref_count
    FROM pg_constraint c
    JOIN pg_class ref ON c.confrelid = ref.oid
    WHERE c.contype = 'f'
      AND ref.relname = 'curriculum'
      AND c.connamespace = 'public'::regnamespace;

    IF ref_count > 0 THEN
        RAISE WARNING 'V131: % foreign key(s) still reference curriculum table — proceeding with caution', ref_count;
    END IF;
END $$;

-- -------------------------------------------------------------
-- 2. Drop old unique indexes on topic (referenced curriculum_id)
-- -------------------------------------------------------------
DROP INDEX IF EXISTS uq_topic_curriculum_code_active;
DROP INDEX IF EXISTS uq_topic_curriculum_sort_active;

-- -------------------------------------------------------------
-- 3. Drop old FK from topic to curriculum
-- -------------------------------------------------------------
ALTER TABLE topic DROP CONSTRAINT IF EXISTS fk_t_curriculum;

-- -------------------------------------------------------------
-- 4. Drop old column curriculum_id from topic
-- -------------------------------------------------------------
ALTER TABLE topic DROP COLUMN IF EXISTS curriculum_id;

-- -------------------------------------------------------------
-- 5. Drop curriculum table
-- -------------------------------------------------------------
DROP TABLE IF EXISTS curriculum CASCADE;

-- -------------------------------------------------------------
-- 6. Drop grade_subject table (deprecated)
-- -------------------------------------------------------------
DROP TABLE IF EXISTS grade_subject CASCADE;

-- -------------------------------------------------------------
-- 7. Comments
-- -------------------------------------------------------------
COMMENT ON TABLE topic IS 'Topic — direct child of ProgramGradeSubject (V131 removed Curriculum layer).';
