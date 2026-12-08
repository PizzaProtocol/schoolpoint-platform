-- =============================================================================
-- V223: Finalize Task-based ownership of question_option
-- =============================================================================
-- V219 already created `task`, added `question_option.task_id`, populated it,
-- enforced NOT NULL/FK and unique (task_id, order_number).
-- This migration removes the remaining legacy question_version_id column so
-- that TaskEntity is the single owner of QuestionOptionEntity.
--
-- Data strategy:
--   V219 created exactly one Task per QuestionVersion (position = 1) and
--   re-parented every existing option to it. Therefore no data copy is needed
--   here; the migration only validates the already-migrated state and drops
--   the obsolete column/FK.
-- =============================================================================

DO $$
DECLARE
    orphan_count BIGINT;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'question_option'
          AND column_name = 'task_id'
    ) THEN
        SELECT COUNT(*) INTO orphan_count
        FROM question_option
        WHERE task_id IS NULL;

        IF orphan_count > 0 THEN
            RAISE EXCEPTION
                'V223 validation failed: % QuestionOption rows have NULL task_id',
                orphan_count;
        END IF;
    ELSE
        RAISE EXCEPTION
            'V223 validation failed: question_option.task_id is missing; apply V219 first';
    END IF;
END $$;

ALTER TABLE question_option
    DROP CONSTRAINT IF EXISTS fk_qo_question_version;

ALTER TABLE question_option
    DROP COLUMN IF EXISTS question_version_id;
