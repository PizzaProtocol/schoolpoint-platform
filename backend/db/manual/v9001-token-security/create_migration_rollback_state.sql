-- create_migration_rollback_state.sql
-- Separate controlled step to create the rollback state tracking table
-- MUST be run ONCE before first Pre-flight execution for V9001
-- Owner: migration user (superuser or table owner equivalent)

CREATE TABLE IF NOT EXISTS app_data.migration_rollback_state (
    migration_version VARCHAR(20) PRIMARY KEY,
    -- Provenance flags
    idx_existed_before BOOLEAN NOT NULL,
    chk_format_existed_before BOOLEAN NOT NULL,
    chk_format_def_before TEXT,
    token_hash_not_null_before BOOLEAN NOT NULL,
    hash_key_id_not_null_before BOOLEAN NOT NULL,
    token_hash_existed_before BOOLEAN NOT NULL,
    hash_key_id_existed_before BOOLEAN NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Restrict access
REVOKE ALL ON app_data.migration_rollback_state FROM PUBLIC;
GRANT SELECT, INSERT ON app_data.migration_rollback_state TO migration_user;
-- No UPDATE/DELETE - baseline must not be modified after capture