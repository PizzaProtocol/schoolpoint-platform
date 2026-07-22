-- =============================================================================
-- V78: Add EDUCATION_SYSTEM to permission_domain enum
-- =============================================================================
-- Must be a separate migration because ALTER TYPE ... ADD VALUE and INSERT
-- referencing the new value cannot share the same transaction in PostgreSQL.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        WHERE t.typname = 'permission_domain'
          AND e.enumlabel = 'EDUCATION_SYSTEM'
    ) THEN
        ALTER TYPE permission_domain ADD VALUE 'EDUCATION_SYSTEM';
    END IF;
END $$;
