-- =============================================================
-- V121: Finalize linear chain invariants + versioning schema
-- =============================================================
-- Fixes schema-level gaps found during Phase 0 audit:
--   1. curriculum.current_version was missing (JPA entity requires it)
--   2. topic.curriculum_id / lesson.topic_id were nullable (Invariant 2)
--   3. activity.activity_type was nullable (Invariant 9)
--   4. program.education_system_id was nullable (chain root)
--   5. Drops legacy columns: curriculum.is_active, lesson.status,
--      lesson.estimated_duration
-- Migration stops (RAISE EXCEPTION) if any orphan prevents NOT NULL.
-- =============================================================

-- -------------------------------------------------------------
-- 0. Pre-flight guards — abort if data would break invariants
-- -------------------------------------------------------------
DO $$
DECLARE
    orphan_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM topic
    WHERE curriculum_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % active topic(s) have no curriculum', orphan_count;
    END IF;

    SELECT COUNT(*) INTO orphan_count
    FROM lesson
    WHERE topic_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % active lesson(s) have no topic', orphan_count;
    END IF;

    SELECT COUNT(*) INTO orphan_count
    FROM activity
    WHERE lesson_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % active activity(ies) have no lesson', orphan_count;
    END IF;

    SELECT COUNT(*) INTO orphan_count
    FROM curriculum
    WHERE program_grade_subject_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % active curriculum record(s) have no program_grade_subject', orphan_count;
    END IF;

    SELECT COUNT(*) INTO orphan_count
    FROM program
    WHERE education_system_id IS NULL AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % active program(s) have no education system', orphan_count;
    END IF;
END $$;

-- -------------------------------------------------------------
-- 1. Curriculum — add missing current_version column
-- -------------------------------------------------------------
ALTER TABLE curriculum
    ADD COLUMN current_version INT NOT NULL DEFAULT 1;

-- -------------------------------------------------------------
-- 2. Topic — make curriculum_id mandatory (Invariant 2)
-- -------------------------------------------------------------
ALTER TABLE topic
    ALTER COLUMN curriculum_id SET NOT NULL;

-- -------------------------------------------------------------
-- 3. Lesson — make topic_id mandatory (Invariant 2)
-- -------------------------------------------------------------
ALTER TABLE lesson
    ALTER COLUMN topic_id SET NOT NULL;

-- -------------------------------------------------------------
-- 4. Activity — make activity_type mandatory (Invariant 9)
-- -------------------------------------------------------------
ALTER TABLE activity
    ALTER COLUMN activity_type SET NOT NULL;

-- -------------------------------------------------------------
-- 5. Program — make education_system_id mandatory (chain root)
-- -------------------------------------------------------------
ALTER TABLE program
    ALTER COLUMN education_system_id SET NOT NULL;

-- -------------------------------------------------------------
-- 6. Drop legacy columns
-- -------------------------------------------------------------
DROP INDEX IF EXISTS idx_curriculum_active;
ALTER TABLE curriculum DROP COLUMN IF EXISTS is_active;

ALTER TABLE lesson DROP COLUMN IF EXISTS status;
ALTER TABLE lesson DROP COLUMN IF EXISTS estimated_duration;

COMMENT ON COLUMN curriculum.current_version IS
    'Version of the content: incremented on every save. publishedVersion <= currentVersion.';
