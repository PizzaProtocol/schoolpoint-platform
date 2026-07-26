-- =============================================================
-- V96: CREATE PARTIAL UNIQUE INDEXES FOR SOFT-DELETE
-- =============================================================
-- ADR-001: Soft-Delete Unique Constraint Strategy
--
-- For entities where soft-deleted records should not block
-- re-creation with the same unique key, replace full UNIQUE
-- CONSTRAINT with PARTIAL UNIQUE INDEX (WHERE is_deleted = false).
--
-- Step 1 of 2: Create partial indexes while old constraints
-- still exist. After verification on staging, run V97 to drop
-- the old constraints.
-- =============================================================

-- =============================================================
-- Pre-flight check: verify no active duplicates exist
-- =============================================================
DO $$
DECLARE
    conflict_count INTEGER;
BEGIN
    -- GradeSubject (program_id, code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT program_id, code FROM grade_subject
        WHERE is_deleted = false
        GROUP BY program_id, code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in grade_subject (program_id, code): %', conflict_count;
    END IF;

    -- GradeSubject (subject_id, grade_id)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT subject_id, grade_id FROM grade_subject
        WHERE is_deleted = false
        GROUP BY subject_id, grade_id HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in grade_subject (subject_id, grade_id): %', conflict_count;
    END IF;

    -- Topic (grade_subject_id, code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT grade_subject_id, code FROM topic
        WHERE is_deleted = false
        GROUP BY grade_subject_id, code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in topic (grade_subject_id, code): %', conflict_count;
    END IF;

    -- Lesson (topic_id, code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT topic_id, code FROM lesson
        WHERE is_deleted = false
        GROUP BY topic_id, code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in lesson (topic_id, code): %', conflict_count;
    END IF;

    -- Activity (lesson_id, code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT lesson_id, code FROM activity
        WHERE is_deleted = false
        GROUP BY lesson_id, code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in activity (lesson_id, code): %', conflict_count;
    END IF;

    -- Curriculum (grade_subject_id, grade_level)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT grade_subject_id, grade_level FROM curriculum
        WHERE is_deleted = false
        GROUP BY grade_subject_id, grade_level HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in curriculum (grade_subject_id, grade_level): %', conflict_count;
    END IF;

    -- SubjectType (code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT code FROM subject_type
        WHERE is_deleted = false
        GROUP BY code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in subject_type (code): %', conflict_count;
    END IF;

    -- LearningArea (code)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT code FROM learning_area
        WHERE is_deleted = false
        GROUP BY code HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in learning_area (code): %', conflict_count;
    END IF;

    -- Draft (content_type, content_id)
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT content_type, content_id FROM draft
        WHERE is_deleted = false
        GROUP BY content_type, content_id HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in draft (content_type, content_id): %', conflict_count;
    END IF;

    RAISE NOTICE 'Pre-flight check passed: no active duplicates found';
END $$;

-- =============================================================
-- Create partial unique indexes
-- =============================================================

-- GradeSubject: unique program code only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_subject_program_code_active
    ON grade_subject (program_id, code)
    WHERE is_deleted = false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_subject_subject_grade_active
    ON grade_subject (subject_id, grade_id)
    WHERE is_deleted = false;

-- Topic: unique code per GradeSubject only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_grade_subject_code_active
    ON topic (grade_subject_id, code)
    WHERE is_deleted = false;

-- Lesson: unique code per Topic only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_lesson_topic_code_active
    ON lesson (topic_id, code)
    WHERE is_deleted = false;

-- Activity: unique code per Lesson only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_activity_lesson_code_active
    ON activity (lesson_id, code)
    WHERE is_deleted = false;

-- Curriculum: one active curriculum per grade level per GradeSubject
CREATE UNIQUE INDEX IF NOT EXISTS uq_curriculum_grade_subject_grade_level_active
    ON curriculum (grade_subject_id, grade_level)
    WHERE is_deleted = false;

-- SubjectType: unique code only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_subject_type_code_active
    ON subject_type (code)
    WHERE is_deleted = false;

-- LearningArea: unique code only for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_area_code_active
    ON learning_area (code)
    WHERE is_deleted = false;

-- Draft: one active draft per content reference
CREATE UNIQUE INDEX IF NOT EXISTS uq_draft_content_type_content_id_active
    ON draft (content_type, content_id)
    WHERE is_deleted = false;
