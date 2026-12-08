-- =============================================================================
-- V219: Create Task table and migrate QuestionVersion → Task → QuestionOption
-- =============================================================================
-- This migration introduces the Task entity between QuestionVersion and QuestionOption.
-- In the legacy model, one QuestionVersion contained one logical task with options.
-- In the new model, QuestionVersion owns a collection of Tasks (position-based ordering),
-- and each Task owns its QuestionOptions.
--
-- Migration strategy:
-- 1. Create task table with all required columns, FKs, and constraints
-- 2. Insert one Task per existing QuestionVersion (position = 1)
-- 3. Add task_id column to question_option
-- 4. Update question_option.task_id to point to the corresponding Task
-- 5. Add FK constraint and unique index on question_option(task_id, order_number)
-- 6. Legacy columns in question_version are preserved for backward compatibility
-- =============================================================================

-- =============================================================================
-- 1. Create task table
-- =============================================================================
CREATE TABLE task (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Owning QuestionVersion (required, not null)
    question_version_id UUID NOT NULL,

    -- Position within QuestionVersion (1-based, unique per version)
    position INT NOT NULL DEFAULT 1,

    -- Task type (mirrors QuestionType enum values)
    task_type VARCHAR(30) NOT NULL,

    -- Main task content/text (legacy question_text)
    content TEXT NOT NULL,

    -- Structured content for INPUT/FILL_GAPS/SENTENCE_BUILDER (legacy content_json)
    content_json JSONB,

    -- General explanation (legacy explanation)
    general_explanation TEXT,

    -- Step-by-step solution (new field, NULL for migrated data)
    step_by_step_solution TEXT,

    -- Optimistic locking
    version BIGINT NOT NULL DEFAULT 0,

    -- Audit timestamps
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT fk_task_question_version
        FOREIGN KEY (question_version_id) REFERENCES question_version(id)
);

-- Index for lookup by QuestionVersion
CREATE INDEX idx_task_question_version ON task(question_version_id);

-- Unique position per QuestionVersion (DEFERRABLE for transactional safety)
ALTER TABLE task
    ADD CONSTRAINT uk_task_question_version_position
    UNIQUE (question_version_id, position)
    DEFERRABLE INITIALLY DEFERRED;

-- =============================================================================
-- 2. Migrate existing QuestionVersion data to Task (one Task per QuestionVersion)
-- =============================================================================
-- For each QuestionVersion, create exactly one Task with position = 1.
-- All content fields are copied from QuestionVersion.
-- step_by_step_solution is initialized to NULL (no source data in legacy model).
INSERT INTO task (
    id,
    question_version_id,
    position,
    task_type,
    content,
    content_json,
    general_explanation,
    step_by_step_solution,
    version,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    qv.id,
    1,                              -- position = 1 (first and only task for this version)
    qv.question_type,               -- task_type ← question_type
    qv.question_text,               -- content ← question_text
    qv.content_json,                -- content_json ← content_json
    qv.explanation,                 -- general_explanation ← explanation
    NULL,                           -- step_by_step_solution (no legacy source)
    0,                              -- version starts at 0
    qv.created_at,                  -- preserve original creation timestamp
    qv.created_at                   -- updated_at = created_at initially
FROM question_version qv;

-- =============================================================================
-- 3. Add task_id column to question_option (nullable for migration)
-- =============================================================================
ALTER TABLE question_option
    ADD COLUMN task_id UUID;

-- Index for the update join and future lookups
CREATE INDEX idx_question_option_task_id ON question_option(task_id);

-- =============================================================================
-- 4. Update question_option.task_id to point to the corresponding Task
-- =============================================================================
-- Each QuestionOption's question_version_id maps to exactly one Task
-- (the one we just created with position = 1 for that QuestionVersion).
UPDATE question_option qo
SET task_id = t.id
FROM task t
WHERE qo.question_version_id = t.question_version_id
  AND t.position = 1;

-- Validation: all QuestionOptions must now have a task_id
DO $$
DECLARE
    orphan_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM question_option
    WHERE task_id IS NULL;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'V219 validation failed: % QuestionOption rows still have NULL task_id after migration', orphan_count;
    END IF;
END $$;

-- =============================================================================
-- 5. Make task_id NOT NULL and add FK constraint
-- =============================================================================
ALTER TABLE question_option
    ALTER COLUMN task_id SET NOT NULL;

ALTER TABLE question_option
    ADD CONSTRAINT fk_question_option_task
        FOREIGN KEY (task_id) REFERENCES task(id);

-- =============================================================================
-- 6. Add unique constraint on (task_id, order_number) for QuestionOption
-- =============================================================================
-- Pre-check: ensure no duplicate (task_id, order_number) pairs exist.
-- This is required because the legacy model had no UNIQUE constraint on
-- (question_version_id, order_number), and Java-level validation in
-- QuestionVersionEntity.addOption() does not guarantee database-level integrity.
DO $$
DECLARE
    duplicate_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO duplicate_count
    FROM (
        SELECT task_id, order_number
        FROM question_option
        GROUP BY task_id, order_number
        HAVING COUNT(*) > 1
    ) duplicates;

    IF duplicate_count > 0 THEN
        RAISE EXCEPTION
            'V219 validation failed: % duplicate task/order_number groups found',
            duplicate_count;
    END IF;
END $$;

ALTER TABLE question_option
    ADD CONSTRAINT uk_question_option_task_order
    UNIQUE (task_id, order_number)
    DEFERRABLE INITIALLY DEFERRED;

-- =============================================================================
-- 7. Validation queries (not executed as part of migration, for manual verification)
-- =============================================================================
-- The following queries can be used to verify the migration after execution:
--
-- 1. QuestionVersion count before/after:
--    SELECT COUNT(*) FROM question_version;
--    SELECT COUNT(*) FROM task;
--    (Should be equal: 1 Task per QuestionVersion)
--
-- 2. Verify content mapping:
--    SELECT qv.id, qv.question_text, qv.question_type, qv.content_json, qv.explanation,
--           t.id, t.content, t.task_type, t.content_json, t.general_explanation, t.step_by_step_solution
--    FROM question_version qv
--    JOIN task t ON t.question_version_id = qv.id
--    WHERE t.position = 1;
--    (question_text=content, question_type=task_type, content_json=content_json, explanation=general_explanation, step_by_step_solution IS NULL)
--
-- 3. QuestionOption count preserved:
--    SELECT COUNT(*) FROM question_option;
--    (Should be unchanged)
--
-- 4. QuestionOption UUIDs preserved:
--    SELECT id FROM question_option;
--    (All original UUIDs should exist)
--
-- 5. No QuestionOption without Task:
--    SELECT COUNT(*) FROM question_option WHERE task_id IS NULL;
--    (Should be 0)
--
-- 6. No Task without QuestionVersion:
--    SELECT COUNT(*) FROM task WHERE question_version_id IS NULL;
--    (Should be 0)
--
-- 7. No duplicate positions:
--    SELECT question_version_id, position, COUNT(*)
--    FROM task
--    GROUP BY question_version_id, position
--    HAVING COUNT(*) > 1;
--    (Should return no rows)
--
-- 8. No duplicate order_numbers within Task:
--    SELECT task_id, order_number, COUNT(*)
--    FROM question_option
--    GROUP BY task_id, order_number
--    HAVING COUNT(*) > 1;
--    (Should return no rows)