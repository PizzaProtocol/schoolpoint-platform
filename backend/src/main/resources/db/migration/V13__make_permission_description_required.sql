-- =============================================================================
-- Make permission description required (NOT NULL)
-- =============================================================================
-- All existing rows already have descriptions, so this is safe.
ALTER TABLE permissions ALTER COLUMN description SET NOT NULL;
