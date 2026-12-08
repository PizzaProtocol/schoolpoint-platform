-- Migration for updated invitation model (Task 1.4)
-- Adds TRIAL/REGISTRATION types, PERSONAL/GROUP modes, target roles, trial duration, and group usage tracking
-- Updates status lifecycle: CREATED, ACTIVE, EXHAUSTED, EXPIRED, REVOKED (legacy: PENDING, ACCEPTED, DECLINED)

-- 1. Make email nullable for GROUP invitations
ALTER TABLE invitations ALTER COLUMN email DROP NOT NULL;

-- V222 already added a narrower target_role CHECK; replace it with the broader
-- four-role constraint later in this migration.
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS chk_invitations_target_role;

-- 2. Add new columns with defaults for backward compatibility.
-- V222 may already have added some of these columns; keep this migration idempotent.
ALTER TABLE invitations
    ADD COLUMN IF NOT EXISTS invitation_type VARCHAR(20) DEFAULT 'REGISTRATION',
    ADD COLUMN IF NOT EXISTS invitation_mode VARCHAR(20) DEFAULT 'PERSONAL',
    ADD COLUMN IF NOT EXISTS target_role VARCHAR(20),
    ADD COLUMN IF NOT EXISTS trial_duration_days INTEGER,
    ADD COLUMN IF NOT EXISTS max_usages INTEGER,
    ADD COLUMN IF NOT EXISTS current_usages INTEGER DEFAULT 0;

ALTER TABLE invitations ALTER COLUMN invitation_type SET DEFAULT 'REGISTRATION';
ALTER TABLE invitations ALTER COLUMN invitation_mode SET DEFAULT 'PERSONAL';

-- 3. Migrate/backfill existing data. The UPDATE is idempotent: it only fills
-- NULL canonical columns and carries over compatible V222 aliases when present.
UPDATE invitations
SET
    target_role = COALESCE(
        target_role,
        CASE
            WHEN type = 'TEACHER' THEN 'TEACHER'
            WHEN type = 'PARENT' THEN 'PARENT'
            WHEN type = 'ADMIN' THEN 'ADMIN'
            ELSE 'TEACHER'
        END
    ),
    invitation_type = COALESCE(invitation_type, 'REGISTRATION'),
    invitation_mode = COALESCE(invitation_mode, mode, 'PERSONAL'),
    trial_duration_days = CASE
        WHEN COALESCE(invitation_type, 'REGISTRATION') = 'REGISTRATION' THEN NULL
        ELSE trial_duration_days
    END,
    max_usages = CASE
        WHEN COALESCE(invitation_mode, mode, 'PERSONAL') = 'GROUP'
            THEN COALESCE(max_usages, max_uses)
        ELSE NULL
    END,
    current_usages = COALESCE(current_usages, used_count, 0);

-- 4. Make target_role NOT NULL after migration
ALTER TABLE invitations ALTER COLUMN target_role SET NOT NULL;

-- 5. Make invitation_type NOT NULL after migration
ALTER TABLE invitations ALTER COLUMN invitation_type SET NOT NULL;

-- 6. Make invitation_mode NOT NULL after migration
ALTER TABLE invitations ALTER COLUMN invitation_mode SET NOT NULL;

-- 7. Make current_usages NOT NULL with default 0
ALTER TABLE invitations ALTER COLUMN current_usages SET NOT NULL;
ALTER TABLE invitations ALTER COLUMN current_usages SET DEFAULT 0;

-- 8. Add check constraints for valid enum values
ALTER TABLE invitations 
    ADD CONSTRAINT chk_invitation_type CHECK (invitation_type IN ('TRIAL', 'REGISTRATION')),
    ADD CONSTRAINT chk_invitation_mode CHECK (invitation_mode IN ('PERSONAL', 'GROUP')),
    ADD CONSTRAINT chk_target_role CHECK (target_role IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN')),
    ADD CONSTRAINT chk_trial_duration_days CHECK (trial_duration_days IS NULL OR (trial_duration_days >= 1 AND trial_duration_days <= 90)),
    ADD CONSTRAINT chk_max_usages CHECK (max_usages IS NULL OR max_usages >= 1),
    ADD CONSTRAINT chk_current_usages CHECK (current_usages >= 0);

-- 9. Add conditional constraint: trial_duration_days required for TRIAL, must be null for REGISTRATION
ALTER TABLE invitations 
    ADD CONSTRAINT chk_trial_duration_consistency CHECK (
        (invitation_type = 'TRIAL' AND trial_duration_days IS NOT NULL AND trial_duration_days BETWEEN 1 AND 90)
        OR (invitation_type = 'REGISTRATION' AND trial_duration_days IS NULL)
    );

-- 10. Add conditional constraint: max_usages only for GROUP mode
ALTER TABLE invitations 
    ADD CONSTRAINT chk_max_usages_mode_consistency CHECK (
        (invitation_mode = 'GROUP' AND max_usages IS NOT NULL AND max_usages >= 1)
        OR (invitation_mode = 'PERSONAL' AND max_usages IS NULL)
    );

-- 11. Add cross-field constraint: current_usages cannot exceed max_usages for GROUP
ALTER TABLE invitations 
    ADD CONSTRAINT chk_current_usages_not_exceed_max CHECK (
        (invitation_mode = 'PERSONAL')
        OR (invitation_mode = 'GROUP' AND max_usages IS NULL)
        OR (current_usages <= max_usages)
    );

-- 12. Add status constraint for new lifecycle
ALTER TABLE invitations 
    ADD CONSTRAINT chk_invitation_status CHECK (status IN ('CREATED', 'ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED', 'PENDING', 'ACCEPTED', 'DECLINED'));

-- 13. Rename old 'type' column to 'legacy_type' for reference (optional, can be dropped later).
-- The current Invitation entity does not map this legacy column, so it must be nullable
-- to avoid blocking inserts. The rename is conditional for idempotent retries.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'invitations'
          AND column_name = 'type'
    ) THEN
        ALTER TABLE invitations RENAME COLUMN type TO legacy_type;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'invitations'
          AND column_name = 'legacy_type'
    ) THEN
        ALTER TABLE invitations ALTER COLUMN legacy_type DROP NOT NULL;
    END IF;
END $$;

-- 14. Update status for existing records: PENDING -> ACTIVE
UPDATE invitations SET status = 'ACTIVE' WHERE status = 'PENDING';

-- 15. Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_invitations_type_mode ON invitations (invitation_type, invitation_mode);
CREATE INDEX IF NOT EXISTS idx_invitations_target_role ON invitations (target_role);
CREATE INDEX IF NOT EXISTS idx_invitations_status_expires ON invitations (status, expires_at);
