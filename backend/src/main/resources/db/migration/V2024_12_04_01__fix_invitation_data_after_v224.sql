-- V2024_12_04_01__fix_invitation_data_after_v224.sql
-- Corrective data migration for the SchoolPoint invitation model.
--
-- Runs after historical migrations: V222 → V224 → V225 → V2024_12_03_01.
--
-- PURPOSE
--   Validate and normalize existing invitation data without deleting any records.
--   If any data cannot be reliably converted, the migration stops with a
--   diagnostic error. No unknown business values are substituted with arbitrary
--   defaults. No historical usage counts are overwritten.
--
-- BUSINESS RULES ENFORCED
--   • invitation_type ∈ {TRIAL, REGISTRATION}
--   • invitation_mode ∈ {PERSONAL, GROUP}
--   • target_role ∈ {STUDENT, TEACHER, PARENT, ADMIN}
--   • status ∈ {CREATED, ACTIVE, EXHAUSTED, EXPIRED, REVOKED, PENDING, ACCEPTED, DECLINED}
--   • TRIAL:  trial_duration_days ∈ [1, 90]
--   • REGISTRATION: trial_duration_days IS NULL
--   • GROUP:  max_usages >= 1 (required)
--   • PERSONAL: max_usages IS NULL (single-use model), current_usages ∈ {0, 1}
--   • current_usages >= 0; for GROUP current_usages <= max_usages
--
-- SAFE NORMALIZATIONS (do not invent business values, do not overwrite history)
--   • PENDING → ACTIVE (legacy status alignment)
--   • PERSONAL with non-null max_usages → max_usages := NULL (contradiction removed)
--   • REGISTRATION with non-null trial_duration_days → trial_duration_days := NULL (contradiction removed)
--   • PERSONAL with current_usages > 1 → STOP with diagnostic (history must not be overwritten)

-- ===========================================================================
-- Phase 1: Validate core enum fields (cannot be auto-corrected)
-- ===========================================================================

DO $$
DECLARE
    c INTEGER;
BEGIN
    -- invitation_type must be TRIAL or REGISTRATION
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE invitation_type IS NOT NULL
      AND invitation_type NOT IN ('TRIAL', 'REGISTRATION');
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % invitation(s) with invalid invitation_type (must be TRIAL or REGISTRATION). These values cannot be reliably converted. Aborting to prevent data loss.', c;
    END IF;

    -- invitation_mode must be PERSONAL or GROUP
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE invitation_mode IS NOT NULL
      AND invitation_mode NOT IN ('PERSONAL', 'GROUP');
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % invitation(s) with invalid invitation_mode (must be PERSONAL or GROUP). These values cannot be reliably converted. Aborting to prevent data loss.', c;
    END IF;

    -- target_role must be STUDENT, TEACHER, PARENT or ADMIN
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE target_role IS NOT NULL
      AND target_role NOT IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN');
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % invitation(s) with invalid target_role (must be STUDENT, TEACHER, PARENT or ADMIN). These values cannot be reliably converted. Aborting to prevent data loss.', c;
    END IF;

    -- status must be one of the valid lifecycle statuses (incl. legacy)
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE status NOT IN ('CREATED', 'ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED', 'PENDING', 'ACCEPTED', 'DECLINED');
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % invitation(s) with invalid status. Valid statuses: CREATED, ACTIVE, EXHAUSTED, EXPIRED, REVOKED, PENDING, ACCEPTED, DECLINED. These values cannot be reliably converted. Aborting to prevent data loss.', c;
    END IF;
END $$;

-- ===========================================================================
-- Phase 2: Validate conditional business rules that CANNOT be auto-fixed
-- ===========================================================================

DO $$
DECLARE
    c INTEGER;
BEGIN
    -- TRIAL: trial_duration_days must be in [1, 90] (we cannot guess the duration)
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE invitation_type = 'TRIAL'
      AND (trial_duration_days IS NULL OR trial_duration_days < 1 OR trial_duration_days > 90);
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % TRIAL invitation(s) with invalid or missing trial_duration_days (must be 1-90). Aborting to prevent data loss.', c;
    END IF;

    -- GROUP: max_usages must be >= 1 (we cannot guess the usage limit)
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE invitation_mode = 'GROUP'
      AND (max_usages IS NULL OR max_usages < 1);
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % GROUP invitation(s) with missing or invalid max_usages (must be >= 1). Aborting to prevent data loss.', c;
    END IF;

    -- current_usages: must be >= 0, and for GROUP cannot exceed max_usages
    -- (we cannot determine which value is wrong if they conflict)
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE current_usages IS NULL
       OR current_usages < 0
       OR (invitation_mode = 'GROUP' AND max_usages IS NOT NULL AND current_usages > max_usages);
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % invitation(s) with invalid current_usages. Must be >= 0 and (for GROUP) <= max_usages. Aborting to prevent data loss.', c;
    END IF;

    -- PERSONAL: current_usages must be 0 or 1 (single-use model).
    -- Values > 1 indicate corrupted usage history that cannot be auto-corrected.
    SELECT COUNT(*) INTO c
    FROM invitations
    WHERE invitation_mode = 'PERSONAL'
      AND current_usages > 1;
    IF c > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_01: Found % PERSONAL invitation(s) with current_usages > 1. PERSONAL invitations are single-use; current_usages must be 0 or 1. Usage history must not be overwritten. Aborting to prevent data loss. Manually verify and correct current_usages before re-running.', c;
    END IF;
END $$;

-- ===========================================================================
-- Phase 3: Safe normalization (removes contradictions, never invents values,
-- never overwrites historical usage counts)
-- ===========================================================================

DO $$
BEGIN
    -- Align legacy status PENDING → ACTIVE
    UPDATE invitations
    SET status = 'ACTIVE'
    WHERE status = 'PENDING';

    -- PERSONAL: max_usages must be NULL (single-use model - contradiction removed)
    UPDATE invitations
    SET max_usages = NULL
    WHERE invitation_mode = 'PERSONAL' AND max_usages IS NOT NULL;

    -- REGISTRATION: trial_duration_days must be NULL (contradiction removed)
    UPDATE invitations
    SET trial_duration_days = NULL
    WHERE invitation_type = 'REGISTRATION' AND trial_duration_days IS NOT NULL;

    RAISE NOTICE 'V2024_12_04_01: Invitation data validation and normalization complete.';
END $$;
