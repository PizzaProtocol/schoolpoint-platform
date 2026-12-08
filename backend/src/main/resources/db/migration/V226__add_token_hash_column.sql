-- =============================================================================
-- V226: Add token_hash column to invitations table
-- =============================================================================
-- PURPOSE
--   Add a token_hash column to store HMAC-SHA-256 hashes of invitation tokens.
--   The column is nullable to maintain compatibility with existing records that
--   still have plaintext tokens in the `token` column. No automatic data
--   migration is performed: existing plaintext tokens are not hashed.
--
-- SECURITY NOTES
--   - The secret key is NOT stored in this migration file.
--   - The secret key is loaded at runtime from SCHOOLPOINT_INVITATION_TOKEN_SECRET.
--   - Existing records keep their plaintext token in the `token` column.
--   - New invitations store only the HMAC-SHA-256 hash in `token_hash`.
--
-- COMPATIBILITY
--   - Existing invitations with NULL token_hash will not be found by hash lookup.
--   - A separate data migration (outside this schema migration) is required to
--   backfill existing records.
--   - Do not drop the `token` column until data migration is confirmed complete.
-- =============================================================================

-- Add nullable token_hash column
ALTER TABLE invitations
    ADD COLUMN IF NOT EXISTS token_hash VARCHAR(64);

-- Add CHECK constraint for hex-encoded SHA-256 format (64 lowercase hex chars)
ALTER TABLE invitations
    DROP CONSTRAINT IF EXISTS chk_invitations_token_hash_format;
ALTER TABLE invitations
    ADD CONSTRAINT chk_invitations_token_hash_format
        CHECK (token_hash IS NULL OR token_hash ~ '^[a-f0-9]{64}$');

-- Add unique index on token_hash (only for non-null values)
CREATE UNIQUE INDEX IF NOT EXISTS uk_invitations_token_hash
    ON invitations (token_hash)
    WHERE token_hash IS NOT NULL;
