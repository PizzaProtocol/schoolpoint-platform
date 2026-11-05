-- Phase 8 / 4 correction: error_details column type mismatch
-- Entity MediaAssetDeletionJobEntity uses String (TEXT) for error_details;
-- V211/V213 defined JSONB, causing Hibernate SQLGrammarException on PostgreSQL.
ALTER TABLE media_asset_deletion_jobs
    ALTER COLUMN error_details TYPE TEXT USING error_details::text;
