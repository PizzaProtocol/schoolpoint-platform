-- =============================================================================
-- V132: Drop grading subsystem tables
-- =============================================================================
-- PRECONDITION: Java code must be updated BEFORE running this migration.
--   - CourseEntity, GradeEntity, GradeRuleEntity, CourseStudentEntity
--     must be removed or refactored
--   - CourseController, GradeController must be removed or refactored
--   - All references to course/grades tables must be removed
--
-- This migration removes:
--   1. course_students (enrollment junction)
--   2. grades (actual grades)
--   3. grade_rules (grade value → points mapping)
--   4. course (teacher + subject + scale binding)
--
-- WARNING: This migration is IRREVERSIBLE. Create a backup before running.
-- WARNING: This drops ALL grade data. Export before running if needed.
-- =============================================================================

-- -------------------------------------------------------------
-- 1. Pre-flight: check for data
-- -------------------------------------------------------------
DO $$
DECLARE
    grade_count INTEGER;
    course_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO grade_count FROM grades;
    SELECT COUNT(*) INTO course_count FROM course;

    IF grade_count > 0 THEN
        RAISE WARNING 'V132: % grade(s) will be lost', grade_count;
    END IF;
    IF course_count > 0 THEN
        RAISE WARNING 'V132: % course(s) will be lost', course_count;
    END IF;
END $$;

-- -------------------------------------------------------------
-- 2. Drop child tables first (FK dependencies)
-- -------------------------------------------------------------
DROP TABLE IF EXISTS course_students CASCADE;
DROP TABLE IF EXISTS grades CASCADE;

-- -------------------------------------------------------------
-- 3. Drop parent tables
-- -------------------------------------------------------------
DROP TABLE IF EXISTS grade_rules CASCADE;
DROP TABLE IF EXISTS course CASCADE;

-- -------------------------------------------------------------
-- 4. Comments
-- =================================================================
COMMENT ON SCHEMA public IS 'Grading subsystem removed in V132. Grade scales and values retained as dictionaries.';
