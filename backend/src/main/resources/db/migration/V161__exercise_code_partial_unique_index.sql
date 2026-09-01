-- Replace global UNIQUE(code) with a partial unique index that only enforces
-- uniqueness among non-deleted exercises. This allows code reuse for soft-deleted rows
-- while preserving the global exercise_code_seq numbering.
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_exercise_code_active
    ON exercise (code)
    WHERE is_deleted = false;
