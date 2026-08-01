-- =============================================================================
-- V107: Extend grade_level table with new columns for the Grade Level dictionary
-- =============================================================================

-- Add new columns
-- Note: id, created_at, updated_at, version already exist from V4
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS sort_order INT;
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS education_system_id BIGINT REFERENCES education_system(id);
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS created_by BIGINT NOT NULL DEFAULT 0;
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS updated_by BIGINT NOT NULL DEFAULT 0;
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;
ALTER TABLE grade_level ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

-- Migrate data: copy level into sort_order
UPDATE grade_level SET sort_order = level WHERE sort_order IS NULL;

-- Make legacy columns nullable (no longer mapped by GradeLevelEntity)
ALTER TABLE grade_level ALTER COLUMN level DROP NOT NULL;
ALTER TABLE grade_level ALTER COLUMN name_key DROP NOT NULL;

-- Migrate data: assign existing grade levels to RUSSIA education system
UPDATE grade_level SET education_system_id = (SELECT id FROM education_system WHERE code = 'RUSSIA')
WHERE education_system_id IS NULL;

-- Drop old unique constraints
ALTER TABLE grade_level DROP CONSTRAINT IF EXISTS uk_grade_level_code;
ALTER TABLE grade_level DROP CONSTRAINT IF EXISTS uk_grade_level_level;

-- Create new partial unique index: (code, education_system_id) unique for active records
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_level_code_system
    ON grade_level(code, education_system_id)
    WHERE is_deleted = FALSE;

-- Add index for education_system_id filtering
CREATE INDEX IF NOT EXISTS idx_grade_level_education_system
    ON grade_level(education_system_id);

-- Add composite index for common query pattern
CREATE INDEX IF NOT EXISTS idx_grade_level_system_active_sort
    ON grade_level(education_system_id, is_deleted, sort_order, name);
