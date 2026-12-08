-- create_rollback_verify_artifact.sql
-- Separate controlled step to create the rollback verification artifact table.
-- MUST be run ONCE before first execution of rollback_v9001.sql for V9001.
-- Запускается от имени DBA (или административной роли). Таблица создаётся
-- от имени запустившей её роли; migration_user получает только SELECT, INSERT.
--
-- This table holds a COPY of baseline values captured before rollback deletion.
-- It is separate from migration_rollback_state (operational baseline) and
-- schoolpoint_migration_provenance (provenance records).
-- Lifecycle: populated by rollback_v9001.sql (inside the rollback transaction,
-- using INSERT ... VALUES with variables from a single FOR UPDATE read of
-- migration_rollback_state so original captured_at from pre-flight baseline
-- is preserved), read by postrollback_verify_v9001.sql, cleaned by DBA after
-- successful verification.

CREATE TABLE IF NOT EXISTS app_data.rollback_verify_artifact (
    migration_version VARCHAR(20) PRIMARY KEY,
    -- Copied baseline values from migration_rollback_state
    idx_existed_before BOOLEAN NOT NULL,
    chk_format_existed_before BOOLEAN NOT NULL,
    chk_format_def_before TEXT,
    token_hash_not_null_before BOOLEAN NOT NULL,
    hash_key_id_not_null_before BOOLEAN NOT NULL,
    token_hash_existed_before BOOLEAN NOT NULL,
    hash_key_id_existed_before BOOLEAN NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- artifact_created_by identifies the role that populated this artifact row
    -- (i.e. the executor of rollback_v9001.sql). It is NOT the pre-flight
    -- baseline capture executor, because migration_rollback_state does not
    -- store a captured_by column. Do not confuse the two.
    artifact_created_by TEXT NOT NULL DEFAULT current_user,
    source_table TEXT NOT NULL DEFAULT 'app_data.migration_rollback_state',
    -- Rollback handoff metadata.
-- rollback_transaction_started_at records now() at the time the INSERT is
-- executed inside the rollback transaction. PostgreSQL now() returns the
-- transaction start time, not the COMMIT time. This column does NOT prove
-- that the transaction committed; visibility of the row after COMMIT is what
-- proves a successful handoff.
    rollback_transaction_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    rollback_transaction_started_by TEXT NOT NULL DEFAULT current_user,
    rollback_outcome VARCHAR(20) NOT NULL DEFAULT 'SUCCESS',
    rollback_script_version VARCHAR(20) NOT NULL DEFAULT '9001'
);

-- Structure validation: проверяет полную структуру таблицы (имён, типов, NOT NULL, PK, DEFAULT).
-- CREATE TABLE IF NOT EXISTS не изменяет уже существующую таблицу, поэтому
-- устаревшая схема не будет исправлена автоматически. Эта проверка гарантирует,
-- что таблица соответствует ожидаемой схеме перед первым запуском rollback_v9001.sql.
DO $$
DECLARE
    v_check_failed BOOLEAN := false;
    v_msg TEXT;
BEGIN
    -- 1. Check column count and names
    IF (SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact') <> 15 THEN
        v_check_failed := true;
        v_msg := 'Неверное количество колонок';
    END IF;

    -- 2. Check each column: name, type, nullability, default
    -- migration_version VARCHAR(20) PRIMARY KEY
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'migration_version'
          AND data_type = 'character varying'
          AND character_maximum_length = 20
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка migration_version: неверный тип/длина/NULL';
    END IF;

    -- idx_existed_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'idx_existed_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка idx_existed_before: неверный тип/NULL';
    END IF;

    -- chk_format_existed_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'chk_format_existed_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка chk_format_existed_before: неверный тип/NULL';
    END IF;

    -- chk_format_def_before TEXT (nullable)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'chk_format_def_before'
          AND data_type = 'text'
          AND is_nullable = 'YES'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка chk_format_def_before: неверный тип/NULL';
    END IF;

    -- token_hash_not_null_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'token_hash_not_null_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка token_hash_not_null_before: неверный тип/NULL';
    END IF;

    -- hash_key_id_not_null_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'hash_key_id_not_null_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка hash_key_id_not_null_before: неверный тип/NULL';
    END IF;

    -- token_hash_existed_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'token_hash_existed_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка token_hash_existed_before: неверный тип/NULL';
    END IF;

    -- hash_key_id_existed_before BOOLEAN NOT NULL
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'hash_key_id_existed_before'
          AND data_type = 'boolean'
          AND is_nullable = 'NO'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка hash_key_id_existed_before: неверный тип/NULL';
    END IF;

    -- captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'captured_at'
          AND data_type = 'timestamp with time zone'
          AND is_nullable = 'NO'
          AND column_default = 'now()'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка captured_at: неверный тип/NULL/DEFAULT';
    END IF;

    -- artifact_created_by TEXT NOT NULL DEFAULT current_user
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'artifact_created_by'
          AND data_type = 'text'
          AND is_nullable = 'NO'
          AND column_default = 'current_user'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка artifact_created_by: неверный тип/NULL/DEFAULT';
    END IF;

    -- source_table TEXT NOT NULL DEFAULT 'app_data.migration_rollback_state'
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'source_table'
          AND data_type = 'text'
          AND is_nullable = 'NO'
          AND column_default = '''app_data.migration_rollback_state'''
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка source_table: неверный тип/NULL/DEFAULT';
    END IF;

    -- rollback_transaction_started_at TIMESTAMPTZ NOT NULL DEFAULT now()
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'rollback_transaction_started_at'
          AND data_type = 'timestamp with time zone'
          AND is_nullable = 'NO'
          AND column_default = 'now()'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка rollback_transaction_started_at: неверный тип/NULL/DEFAULT';
    END IF;

    -- rollback_transaction_started_by TEXT NOT NULL DEFAULT current_user
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'rollback_transaction_started_by'
          AND data_type = 'text'
          AND is_nullable = 'NO'
          AND column_default = 'current_user'
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка rollback_transaction_started_by: неверный тип/NULL/DEFAULT';
    END IF;

    -- rollback_outcome VARCHAR(20) NOT NULL DEFAULT 'SUCCESS'
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'rollback_outcome'
          AND data_type = 'character varying'
          AND character_maximum_length = 20
          AND is_nullable = 'NO'
          AND column_default = '''SUCCESS'''
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка rollback_outcome: неверный тип/длина/NULL/DEFAULT';
    END IF;

    -- rollback_script_version VARCHAR(20) NOT NULL DEFAULT '9001'
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'rollback_verify_artifact'
          AND column_name = 'rollback_script_version'
          AND data_type = 'character varying'
          AND character_maximum_length = 20
          AND is_nullable = 'NO'
          AND column_default = '''9001'''
    ) THEN
        v_check_failed := true;
        v_msg := 'Колонка rollback_script_version: неверный тип/длина/NULL/DEFAULT';
    END IF;

    -- 3. Check PRIMARY KEY on migration_version specifically
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON kcu.constraint_catalog = tc.constraint_catalog
         AND kcu.constraint_schema = tc.constraint_schema
         AND kcu.constraint_name = tc.constraint_name
         AND kcu.table_catalog = tc.table_catalog
         AND kcu.table_schema = tc.table_schema
         AND kcu.table_name = tc.table_name
        WHERE tc.table_schema = 'app_data'
          AND tc.table_name = 'rollback_verify_artifact'
          AND tc.constraint_type = 'PRIMARY KEY'
        GROUP BY
            tc.constraint_catalog,
            tc.constraint_schema,
            tc.constraint_name,
            tc.table_catalog,
            tc.table_schema,
            tc.table_name
        HAVING COUNT(*) = 1
           AND BOOL_AND(
               kcu.column_name = 'migration_version'
               AND kcu.ordinal_position = 1
           )
    ) THEN
        v_check_failed := true;
        v_msg := 'NO-GO: rollback_verify_artifact must have a single-column PRIMARY KEY on migration_version';
    END IF;

    IF v_check_failed THEN
        RAISE EXCEPTION 'CREATE ROLLBACK VERIFY ARTIFACT ABORTED: таблица app_data.rollback_verify_artifact имеет неверную структуру: %. Проверка подтверждает имена, типы, NOT NULL, DEFAULT и PRIMARY KEY на migration_version. Таблица должна быть создана текущей версией DDL перед первым запуском rollback_v9001.sql.', v_msg;
    END IF;
END;
$$;

-- Restrict access for non-owner roles.
-- Примечание: владелец таблицы сохраняет все права независимо от ACL.
-- Если таблица создана от имени migration_user, то migration_user является
-- владельцем и ACL не ограничивают его права на UPDATE/DELETE.
-- Предпочтительная модель: таблица создаётся от имени DBA, а migration_user
-- получает только SELECT, INSERT.
REVOKE ALL ON app_data.rollback_verify_artifact FROM PUBLIC;
GRANT SELECT, INSERT ON app_data.rollback_verify_artifact TO migration_user;
-- UPDATE/DELETE не предоставляются migration_user явно. Владельцу таблицы
-- ACL не запрещают изменение данных; это ограничение должно обеспечиваться
-- процедурно (только DBA выполняет очистку артефакта).
