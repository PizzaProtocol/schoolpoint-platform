-- =============================================================================
-- V58: Clean permission entity — remove redundant columns
-- =============================================================================
-- Removes columns that are no longer needed after architectural review:
--   - description       → replaced by short_description + long_description
--   - name_key          → name is the canonical source (pre-populated in Russian)
--   - description_key   → short_description + long_description are canonical
--
-- Also converts domain from VARCHAR to PermissionDomain enum.
-- =============================================================================

-- Step 1: Drop redundant columns
ALTER TABLE permissions DROP COLUMN IF EXISTS description;
ALTER TABLE permissions DROP COLUMN IF EXISTS name_key;
ALTER TABLE permissions DROP COLUMN IF EXISTS description_key;

-- Step 2: Drop indexes on removed columns
DROP INDEX IF EXISTS idx_permissions_name_key;
DROP INDEX IF EXISTS idx_permissions_description_key;

-- Step 3: Convert domain from VARCHAR to enum
-- Create enum type if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'permission_domain') THEN
        CREATE TYPE permission_domain AS ENUM (
            'DASHBOARD', 'USERS', 'SECURITY', 'AUDIT', 'SETTINGS',
            'INFRASTRUCTURE', 'SYSTEM', 'ORGANIZATION', 'IDENTITY',
            'ONBOARDING', 'CURRICULUM', 'ASSESSMENT', 'GAMIFICATION',
            'WORKSPACE', 'REPORTING'
        );
    END IF;
END $$;

-- Add temporary column with enum type
ALTER TABLE permissions ADD COLUMN domain_new permission_domain;

-- Copy data
UPDATE permissions SET domain_new = domain::permission_domain;

-- Drop old column and rename new one
ALTER TABLE permissions DROP COLUMN domain;
ALTER TABLE permissions RENAME COLUMN domain_new TO domain;

-- Set NOT NULL
ALTER TABLE permissions ALTER COLUMN domain SET NOT NULL;
