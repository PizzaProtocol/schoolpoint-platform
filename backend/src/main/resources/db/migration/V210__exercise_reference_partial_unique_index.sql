-- =============================================================
-- V210: ExerciseReference — partial unique index for activity_id
-- =============================================================
-- Problem: V174 created a full UNIQUE constraint on activity_id.
--          After soft-delete, the old activity_id value remains
--          "occupied", preventing a new active ExerciseReference
--          for the same Activity.
-- Fix:     Replace the full UNIQUE constraint with a partial
--          unique index that only enforces uniqueness among
--          non-deleted records (WHERE is_deleted = false).
-- Pattern: ADR-001 (cf. V96/V97, V161).
-- =============================================================

-- =============================================================
-- Pre-flight check: verify no active duplicates exist
-- =============================================================
DO $$
DECLARE
    conflict_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO conflict_count FROM (
        SELECT activity_id FROM exercise_references
        WHERE is_deleted = false
        GROUP BY activity_id HAVING COUNT(*) > 1
    ) dup;
    IF conflict_count > 0 THEN
        RAISE EXCEPTION 'Active duplicates found in exercise_references (activity_id): %', conflict_count;
    END IF;

    RAISE NOTICE 'Pre-flight check passed: no active duplicates found for exercise_references.activity_id';
END $$;

-- =============================================================
-- Create partial unique index (only active records)
-- =============================================================
CREATE UNIQUE INDEX uq_exercise_reference_activity_active
    ON exercise_references (activity_id)
    WHERE is_deleted = false;

-- =============================================================
-- Drop the old full UNIQUE constraint
-- =============================================================
-- PostgreSQL auto-generates the constraint name for inline UNIQUE:
-- typically "exercise_references_activity_id_key"
ALTER TABLE exercise_references
    DROP CONSTRAINT exercise_references_activity_id_key;

-- =============================================================
-- Verification note:
--   - Active ExerciseReferences: uniqueness enforced (1 per activity_id)
--   - Soft-deleted ExerciseReferences: no longer block re-use of activity_id
--   - Historical soft-deleted records preserved
--   - Insert after soft-delete now works
--   - Duplicate active insert still blocked by partial index
-- =============================================================