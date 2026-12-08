-- =============================================================================
-- V2024_12_04_03: Invalidate legacy invitations with plaintext tokens
-- =============================================================================
-- PURPOSE
--   Invalidate existing invitations that still store plaintext tokens in the
--   `token` column and have no HMAC-SHA-256 hash in `token_hash`.
--   These legacy records are revoked (status = 'REVOKED') and their plaintext
--   token is cleared (token = NULL) to prevent further use.
--
-- TARGET CRITERION (product decision LEGACY-INVITATION-TOKENS-01)
--   token_hash IS NULL
--
-- SECURITY NOTES
--   - New invitations (created after V226) store only token_hash and are NOT
--     affected by this migration (token_hash IS NOT NULL).
--   - The secret key is NOT stored in this migration file.
--   - revoked_by_id and revoked_by_username are intentionally left NULL;
--     no synthetic values are invented.
--   - The `token` column is NOT dropped; it is only cleared for revoked records.
--
-- COMPATIBILITY
--   - Records with token_hash IS NOT NULL are not modified.
--   - Existing revoked_at values are preserved.
-- =============================================================================

-- Invalidate legacy invitations with plaintext tokens
UPDATE invitations
SET
    status = 'REVOKED',
    token = NULL,
    revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
WHERE token_hash IS NULL;

-- Verify migration results
DO $$
DECLARE
    v_valid_count INTEGER;
    v_revoked_count INTEGER;
    v_verified_count INTEGER;
BEGIN
    -- Count records that did NOT reach the required final state:
    -- token_hash IS NULL AND (status IS DISTINCT FROM 'REVOKED' OR token IS NOT NULL OR revoked_at IS NULL)
    SELECT COUNT(*) INTO v_valid_count
    FROM invitations
    WHERE token_hash IS NULL
      AND (
          status IS DISTINCT FROM 'REVOKED'
          OR token IS NOT NULL
          OR revoked_at IS NULL
      );

    IF v_valid_count > 0 THEN
        RAISE EXCEPTION
            'V2024_12_04_03: % legacy invitation(s) did not reach required final state (REVOKED, token=NULL, revoked_at set). Migration incomplete.', v_valid_count;
    END IF;

    -- Count records successfully revoked
    SELECT COUNT(*) INTO v_revoked_count
    FROM invitations
    WHERE token_hash IS NULL
      AND status = 'REVOKED'
      AND token IS NULL;

    -- Count records fully verified (all three conditions met)
    SELECT COUNT(*) INTO v_verified_count
    FROM invitations
    WHERE token_hash IS NULL
      AND status = 'REVOKED'
      AND token IS NULL
      AND revoked_at IS NOT NULL;

    RAISE NOTICE
        'V2024_12_04_03: Migration complete. % legacy invitation(s) revoked, % fully verified.', v_revoked_count, v_verified_count;
END
$$;
