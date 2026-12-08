-- =============================================================================
-- V227: Make invitations.token column nullable
-- =============================================================================
-- PURPOSE
--   The invitations.token column (created in V3 as NOT NULL) stored plaintext tokens.
--   New invitations now store only the HMAC-SHA-256 hash in token_hash (added by V226).
--   The token column is no longer written by the application, so it must be nullable
--   to allow INSERT of new records that only populate token_hash.
--
-- SECURITY NOTES
--   - The column still contains plaintext tokens for existing records.
--   - Do not drop this column until a data migration has populated token_hash for all
--   existing records and the application no longer depends on token.
--   - No secret key is stored in this migration file.
--
-- COMPATIBILITY
--   - Existing records keep their plaintext token values.
--   - New records will have token = NULL and token_hash populated.
-- =============================================================================

ALTER TABLE invitations
    ALTER COLUMN token DROP NOT NULL;
