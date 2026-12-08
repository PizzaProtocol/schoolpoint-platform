-- V2024_12_04_02__align_invitation_constraints.sql
-- Align invitations table constraints with the target invitation model.
--
-- Runs after V2024_12_04_01.
--
-- PURPOSE
--   Ensure all CHECK constraints, nullability, and defaults on the invitations
--   table match the target business model.
--
-- KEY CONFLICT RESOLVED
--   V222 created chk_invitations_target_role with only STUDENT/TEACHER.
--   V224 / V2024_12_03_01 created chk_target_role with STUDENT/TEACHER/PARENT/ADMIN.
--   If both exist, the narrower V222 constraint blocks PARENT and ADMIN.
--   This migration drops the legacy narrow constraint if it is still present.
--
-- TARGET MODEL RULES
--   • PERSONAL: email обязателен (NOT NULL)
--   • GROUP: email необязателен (nullable)
--   • target_role: STUDENT, TEACHER, PARENT, ADMIN
--
-- NO BUSINESS CONSTRAINT IS WEAKENED. Constraints unrelated to invitations
-- are left untouched.

DO $$
BEGIN
    -- =========================================================================
    -- 0. Validate existing data before adding the PERSONAL email constraint
    -- =========================================================================
    -- PERSONAL invitations require email. If any PERSONAL invitation has
    -- NULL email, adding the CHECK constraint would fail. Stop with diagnosis.
    IF EXISTS (
        SELECT 1
        FROM invitations
        WHERE invitation_mode = 'PERSONAL'
          AND email IS NULL
    ) THEN
        RAISE EXCEPTION 'V2024_12_04_02: Found PERSONAL invitation(s) with NULL email. Target model requires email for PERSONAL invitations. Aborting to prevent constraint violation. Manually assign emails or change mode to GROUP before re-running.';
    END IF;

    -- =========================================================================
    -- 1. Resolve target_role constraint conflict
    -- =========================================================================
    -- Drop the legacy narrow chk_invitations_target_role (V222) if present.
    -- It allows only STUDENT/TEACHER and would block PARENT and ADMIN even when
    -- the broader chk_target_role (V224/V2024_12_03_01) also exists.
    IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_invitations_target_role'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations DROP CONSTRAINT chk_invitations_target_role;
    END IF;

    -- =========================================================================
    -- 2. Ensure email is nullable for GROUP invitations
    -- =========================================================================
    ALTER TABLE invitations ALTER COLUMN email DROP NOT NULL;

    -- =========================================================================
    -- 3. Ensure core enum CHECK constraints exist with correct definitions
    -- =========================================================================

    -- invitation_type: TRIAL or REGISTRATION
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_invitation_type'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_invitation_type CHECK (invitation_type IN ('TRIAL', 'REGISTRATION'));
    END IF;

    -- invitation_mode: PERSONAL or GROUP
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_invitation_mode'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_invitation_mode CHECK (invitation_mode IN ('PERSONAL', 'GROUP'));
    END IF;

    -- target_role: STUDENT, TEACHER, PARENT, ADMIN (four roles)
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_target_role'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_target_role CHECK (target_role IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN'));
    END IF;

    -- status: valid lifecycle statuses including legacy values
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_invitation_status'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_invitation_status CHECK (
            status IN ('CREATED', 'ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED', 'PENDING', 'ACCEPTED', 'DECLINED')
        );
    END IF;

    -- =========================================================================
    -- 4. Ensure conditional business-rule CHECK constraints exist
    -- =========================================================================

    -- PERSONAL requires email; GROUP email is optional
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_email_personal_required'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_email_personal_required CHECK (
            (invitation_mode = 'PERSONAL' AND email IS NOT NULL)
            OR invitation_mode = 'GROUP'
        );
    END IF;

    -- trial_duration_days: TRIAL requires 1-90, REGISTRATION requires NULL
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_trial_duration_consistency'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_trial_duration_consistency CHECK (
            (invitation_type = 'TRIAL' AND trial_duration_days IS NOT NULL AND trial_duration_days BETWEEN 1 AND 90)
            OR (invitation_type = 'REGISTRATION' AND trial_duration_days IS NULL)
        );
    END IF;

    -- max_usages: GROUP requires >= 1 (non-null), PERSONAL requires NULL
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_max_usages_mode_consistency'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_max_usages_mode_consistency CHECK (
            (invitation_mode = 'GROUP' AND max_usages IS NOT NULL AND max_usages >= 1)
            OR (invitation_mode = 'PERSONAL' AND max_usages IS NULL)
        );
    END IF;

    -- current_usages >= 0
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_current_usages_nonneg'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_current_usages_nonneg CHECK (current_usages >= 0);
    END IF;

    -- current_usages <= max_usages for GROUP
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_current_usages_not_exceed_max'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_current_usages_not_exceed_max CHECK (
            (invitation_mode = 'PERSONAL')
            OR (invitation_mode = 'GROUP' AND max_usages IS NULL)
            OR (current_usages <= max_usages)
        );
    END IF;

    -- PERSONAL: current_usages <= 1 (single-use model)
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_current_usages_personal_limit'
          AND conrelid = 'invitations'::regclass
    ) THEN
        ALTER TABLE invitations
        ADD CONSTRAINT chk_current_usages_personal_limit CHECK (
            (invitation_mode = 'GROUP')
            OR (invitation_mode = 'PERSONAL' AND current_usages <= 1)
        );
    END IF;

    -- =========================================================================
    -- 5. Ensure NOT NULL constraints and defaults on required columns
    -- =========================================================================
    ALTER TABLE invitations ALTER COLUMN invitation_type SET NOT NULL;
    ALTER TABLE invitations ALTER COLUMN invitation_mode SET NOT NULL;
    ALTER TABLE invitations ALTER COLUMN target_role SET NOT NULL;
    ALTER TABLE invitations ALTER COLUMN current_usages SET NOT NULL;
    ALTER TABLE invitations ALTER COLUMN current_usages SET DEFAULT 0;

    RAISE NOTICE 'V2024_12_04_02: Invitation constraints alignment complete.';
END $$;
