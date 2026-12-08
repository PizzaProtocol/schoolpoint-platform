-- postrollback_verify_v9001.sql
-- Post-rollback verification for V9001 Manual Rollback (State C).
-- Verifies the actual restored state matches the baseline captured before V9001 migration.
-- MUST be run AFTER rollback_v9001.sql completes successfully.
-- Reads baseline values from app_data.rollback_verify_artifact (populated by
-- rollback_v9001.sql inside the rollback transaction, BEFORE the operational
-- baseline row in migration_rollback_state is deleted).
--
-- REQUIRES psql client: this script uses \set ON_ERROR_STOP on (psql meta-command).
-- Run with: psql -v ON_ERROR_STOP=1 -f postrollback_verify_v9001.sql
-- Other SQL clients may not support this meta-command and will fail before executing checks.
--
-- Checks (all based on verification artifact values, NOT deleted migration_rollback_state):
--   1. Artifact metadata integrity: migration_version, rollback_outcome,
--      rollback_script_version, source_table, captured_at/by,
--      rollback_transaction_started_at/by are all present and correct.
--   2. Index: verify absence if idx_existed_before=FALSE, presence if idx_existed_before=TRUE
--   3. CHECK constraint: verify absence if chk_format_existed_before=FALSE, presence+def if TRUE
--   4. token_hash NOT NULL state: verify per baseline token_hash_not_null_before
--   5. hash_key_id NOT NULL state: verify per baseline hash_key_id_not_null_before
--   6. Column existence: verify token_hash_existed_before and hash_key_id_existed_before
--   7. Baseline cleanup: migration_rollback_state row for V9001 must be removed
--   8. Provenance cleanup: schoolpoint_migration_provenance rows for V9001 must be removed
--   9. Flyway history: V9001 row with success=true must remain (presence only; full
--      immutability is NOT claimed — original Flyway field values are not preserved
--      in the baseline or artifact).
--
-- Failure behavior: Raises EXCEPTION with 'POSTROLLBACK NO-GO' prefix on any mismatch.
-- Success: Final DO block raises NOTICE with verification summary.

\set ON_ERROR_STOP on

BEGIN;

-- ============================================================
-- Phase 1-3: Read baseline from artifact and verify restoration.
-- All in one DO block so baseline variables are in scope for every check.
-- ============================================================

DO $$
DECLARE
    -- Baseline values from verification artifact
    v_idx_existed_before BOOLEAN;
    v_chk_format_existed_before BOOLEAN;
    v_chk_format_def_before TEXT;
    v_token_hash_not_null_before BOOLEAN;
    v_hash_key_id_not_null_before BOOLEAN;
    v_token_hash_existed_before BOOLEAN;
    v_hash_key_id_existed_before BOOLEAN;

    -- Rollback handoff metadata
    v_rollback_outcome VARCHAR(20);
    v_rollback_script_version VARCHAR(20);
    v_source_table TEXT;
    v_captured_at TIMESTAMPTZ;
    v_artifact_created_by TEXT;
    v_rollback_transaction_started_at TIMESTAMPTZ;
    v_rollback_transaction_started_by TEXT;

    -- Phase 2 local variables
    v_constraint_found BOOLEAN;
    v_constraint_def TEXT;
    v_token_hash_found BOOLEAN;
    v_hash_key_id_found BOOLEAN;
    v_token_hash_not_null BOOLEAN;
    v_hash_key_id_not_null BOOLEAN;

    -- Phase 3 local variables
    v_flyway_success_count INT;
BEGIN
    -- ============================================================
    -- Phase 1: Read and validate verification artifact metadata
    -- ============================================================

    -- Verify artifact row exists for V9001. If no row, no successful rollback
    -- handoff occurred (rollback either never ran or failed before commit).
    IF NOT EXISTS (
        SELECT 1 FROM app_data.rollback_verify_artifact
        WHERE migration_version = '9001'
    ) THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Нет записи верификации для V9001 в app_data.rollback_verify_artifact. Rollback не был выполнен или handoff не произошёл.';
    END IF;

    -- Read artifact metadata and baseline values in a single query.
    -- rollback_outcome = 'SUCCESS' alone does NOT prove COMMIT; the visible
    -- row after the rollback transaction commits is what proves the handoff.
    SELECT
        rollback_outcome,
        rollback_script_version,
        source_table,
        captured_at,
        artifact_created_by,
        rollback_transaction_started_at,
        rollback_transaction_started_by,
        idx_existed_before,
        chk_format_existed_before,
        chk_format_def_before,
        token_hash_not_null_before,
        hash_key_id_not_null_before,
        token_hash_existed_before,
        hash_key_id_existed_before
    INTO STRICT
        v_rollback_outcome,
        v_rollback_script_version,
        v_source_table,
        v_captured_at,
        v_artifact_created_by,
        v_rollback_transaction_started_at,
        v_rollback_transaction_started_by,
        v_idx_existed_before,
        v_chk_format_existed_before,
        v_chk_format_def_before,
        v_token_hash_not_null_before,
        v_hash_key_id_not_null_before,
        v_token_hash_existed_before,
        v_hash_key_id_existed_before
    FROM app_data.rollback_verify_artifact
    WHERE migration_version = '9001';

    -- Validate artifact metadata integrity
    IF v_rollback_outcome IS DISTINCT FROM 'SUCCESS' THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: rollback_outcome не SUCCESS (получено: %). Только успешный rollback может быть верифицирован.', v_rollback_outcome;
    END IF;

    IF v_rollback_script_version IS DISTINCT FROM '9001' THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: rollback_script_version не 9001 (получено: %). Артефакт относится к другой операции отката.', v_rollback_script_version;
    END IF;

    IF v_source_table IS DISTINCT FROM 'app_data.migration_rollback_state' THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: source_table не app_data.migration_rollback_state (получено: %). Артефакт не является копией операционного baseline.', v_source_table;
    END IF;

    IF v_captured_at IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: captured_at имеет значение NULL. Время первоначального capture baseline не зафиксировано.';
    END IF;

    IF v_artifact_created_by IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: artifact_created_by имеет значение NULL. Исполнитель создания артефакта не зафиксирован.';
    END IF;

    IF v_rollback_transaction_started_at IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: rollback_transaction_started_at имеет значение NULL. Время запуска транзакции отката не зафиксировано.';
    END IF;

    IF v_rollback_transaction_started_by IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: rollback_transaction_started_by имеет значение NULL. Исполнитель транзакции отката не зафиксирован.';
    END IF;

    -- Validate that all baseline values are present (not NULL)
    IF v_idx_existed_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле idx_existed_before имеет значение NULL.';
    END IF;
    IF v_chk_format_existed_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле chk_format_existed_before имеет значение NULL.';
    END IF;
    IF v_token_hash_not_null_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле token_hash_not_null_before имеет значение NULL.';
    END IF;
    IF v_hash_key_id_not_null_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле hash_key_id_not_null_before имеет значение NULL.';
    END IF;
    IF v_token_hash_existed_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле token_hash_existed_before имеет значение NULL.';
    END IF;
    IF v_hash_key_id_existed_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: поле hash_key_id_existed_before имеет значение NULL.';
    END IF;

    -- Validate chk_format_def_before semantics consistency
    IF v_chk_format_existed_before AND v_chk_format_def_before IS NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: chk_format_existed_before = TRUE, но chk_format_def_before = NULL.';
    END IF;
    IF NOT v_chk_format_existed_before AND v_chk_format_def_before IS NOT NULL THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Артефакт верификации: chk_format_existed_before = FALSE, но chk_format_def_before заполнен.';
    END IF;

    -- ============================================================
    -- Phase 2: Verify object restoration state
    -- ============================================================

    -- 2.1 Index verification (handles both originally absent and originally existing cases)
    IF v_idx_existed_before THEN
        -- Index existed before V9001: verify it exists AND matches expected structure.
        -- Примечание: baseline хранит только флаг idx_existed_before, а не параметры индекса.
        -- Для V9001 этот случай невозможен (миграция создаёт индекс, baseline всегда FALSE),
        -- но проверка полная для универсальности скрипта верификации.
        -- Проверяются: имя, таблица, столбец, уникальность, валидность, готовность,
        -- отсутствие предиката, один атрибут, НЕ primary, НЕ exclusion, immediate,
        -- метод доступа btree. (opclass не проверяется явно; для btree на стандартных типах
        -- используется класс операторов по умолчанию.)
        -- Проверка только по факту существования давала бы ложное подтверждение.
        IF NOT EXISTS (
            SELECT 1 FROM pg_index i
            JOIN pg_class c ON i.indexrelid = c.oid
            JOIN pg_namespace n ON c.relnamespace = n.oid
            JOIN pg_am am ON c.relam = am.oid
            JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
            WHERE n.nspname = 'app_data'
              AND c.relname = 'uk_invitations_token_hash'
              AND i.indrelid = 'app_data.invitations'::regclass
              AND i.indisvalid = true
              AND i.indisready = true
              AND i.indisunique = true
              AND i.indisprimary = false
              AND i.indisexclusion = false
              AND i.indimmediate = true
              AND i.indpred IS NULL
              AND a.attname = 'token_hash'
              AND i.indnkeyatts = 1
              AND i.indnatts = 1
              AND am.amname = 'btree'
        ) THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Индекс uk_invitations_token_hash отсутствует или не соответствует исходной структуре, но baseline зафиксировал, что он существовал до V9001. Исходное состояние не восстановлено.';
        END IF;
    ELSE
        -- Index did NOT exist before V9001: verify it does NOT exist after rollback
        IF EXISTS (
            SELECT 1 FROM pg_index i
            JOIN pg_class c ON i.indexrelid = c.oid
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE n.nspname = 'app_data'
              AND c.relname = 'uk_invitations_token_hash'
        ) THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Индекс uk_invitations_token_hash всё ещё существует, но baseline зафиксировал, что он не существовал до V9001. Rollback не удалил индекс.';
        END IF;
    END IF;

    -- 2.2 CHECK constraint verification (handles both originally absent and originally existing cases)
    -- Check if constraint exists
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE connamespace = 'app_data'::regnamespace
          AND conrelid = 'app_data.invitations'::regclass
          AND conname = 'chk_invitations_token_hash_format'
          AND contype = 'c'
    ) INTO v_constraint_found;

    IF v_chk_format_existed_before THEN
        -- Constraint existed before V9001: verify it exists and matches original definition
        IF NOT v_constraint_found THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Ограничение chk_invitations_token_hash_format отсутствует, но baseline зафиксировал, что оно существовало до V9001. Исходное состояние не восстановлено.';
        END IF;

        -- Verify constraint definition matches captured baseline
        SELECT pg_get_constraintdef(oid) INTO v_constraint_def
        FROM pg_constraint
        WHERE connamespace = 'app_data'::regnamespace
          AND conrelid = 'app_data.invitations'::regclass
          AND conname = 'chk_invitations_token_hash_format'
          AND contype = 'c';

        IF v_constraint_def IS DISTINCT FROM v_chk_format_def_before THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Ограничение chk_invitations_token_hash_format имеет определение %, не совпадающее с захваченным baseline: %.',
                v_constraint_def,
                v_chk_format_def_before;
        END IF;
    ELSE
        -- Constraint did NOT exist before V9001: verify it does NOT exist after rollback
        IF v_constraint_found THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Ограничение chk_invitations_token_hash_format всё ещё существует, но baseline зафиксировал, что оно не существовало до V9001. Rollback не удалило ограничение.';
        END IF;
    END IF;

    -- 2.3 Column existence verification (V-01): use existed_before flags
    -- BLOCKER-01: Verify column existence BEFORE reading attnotnull.
    -- If column does not exist, attnotnull read returns NULL and must be caught.

    -- token_hash column existence
    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass
          AND attname = 'token_hash'
          AND NOT attisdropped
          AND attnum > 0
    ) INTO v_token_hash_found;

    IF v_token_hash_existed_before AND NOT v_token_hash_found THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка token_hash отсутствует, но baseline зафиксировал, что она существовала до V9001.';
    END IF;
    IF NOT v_token_hash_existed_before AND v_token_hash_found THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка token_hash присутствует, но baseline зафиксировал, что она не существовала до V9001.';
    END IF;

    -- hash_key_id column existence
    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass
          AND attname = 'hash_key_id'
          AND NOT attisdropped
          AND attnum > 0
    ) INTO v_hash_key_id_found;

    IF v_hash_key_id_existed_before AND NOT v_hash_key_id_found THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка hash_key_id отсутствует, но baseline зафиксировал, что она существовала до V9001.';
    END IF;
    IF NOT v_hash_key_id_existed_before AND v_hash_key_id_found THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка hash_key_id присутствует, но baseline зафиксировал, что она не существовала до V9001.';
    END IF;

    -- 2.4 NOT NULL state verification (V-04): verify baseline properties
    -- Only verify attnotnull for columns that existed before V9001.
    -- If a column did not exist before V9001, its absence was already verified
    -- in 2.3; no NOT NULL check is needed.

    -- token_hash NOT NULL state verification (only if column existed before V9001)
    IF v_token_hash_existed_before THEN
        SELECT attnotnull INTO v_token_hash_not_null
        FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass
          AND attname = 'token_hash'
          AND NOT attisdropped
          AND attnum > 0;

        IF v_token_hash_not_null IS NULL THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Не удалось достоверно определить состояние NOT NULL колонки token_hash (attnotnull = NULL). Колонка должна существовать согласно baseline.';
        END IF;

        IF v_token_hash_not_null_before AND NOT v_token_hash_not_null THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка token_hash не имеет NOT NULL, но baseline зафиксировал, что она имела NOT NULL до V9001. Состояние не соответствует исходному.';
        END IF;
        IF NOT v_token_hash_not_null_before AND v_token_hash_not_null THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка token_hash имеет NOT NULL, но baseline зафиксировал, что она была nullable до V9001. Rollback не снял NOT NULL.';
        END IF;
    END IF;

    -- hash_key_id NOT NULL state verification (only if column existed before V9001)
    IF v_hash_key_id_existed_before THEN
        SELECT attnotnull INTO v_hash_key_id_not_null
        FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass
          AND attname = 'hash_key_id'
          AND NOT attisdropped
          AND attnum > 0;

        IF v_hash_key_id_not_null IS NULL THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Не удалось достоверно определить состояние NOT NULL колонки hash_key_id (attnotnull = NULL). Колонка должна существовать согласно baseline.';
        END IF;

        IF v_hash_key_id_not_null_before AND NOT v_hash_key_id_not_null THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка hash_key_id не имеет NOT NULL, но baseline зафиксировал, что она имела NOT NULL до V9001. Состояние не соответствует исходному.';
        END IF;
        IF NOT v_hash_key_id_not_null_before AND v_hash_key_id_not_null THEN
            RAISE EXCEPTION 'POSTROLLBACK NO-GO: Колонка hash_key_id имеет NOT NULL, но baseline зафиксировал, что она была nullable до V9001. Rollback не снял NOT NULL.';
        END IF;
    END IF;

    -- ============================================================
    -- Phase 3: Verify cleanup of service records
    -- ============================================================

    -- 3.1 Baseline cleanup verification
    IF EXISTS (
        SELECT 1 FROM app_data.migration_rollback_state
        WHERE migration_version = '9001'
    ) THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Baseline запись для V9001 всё ещё находится в app_data.migration_rollback_state. Rollback не очистил baseline.';
    END IF;

    -- 3.2 Provenance cleanup verification
    IF EXISTS (
        SELECT 1 FROM app_data.schoolpoint_migration_provenance
        WHERE migration_id = '9001'
    ) THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Записи провенанса для V9001 всё ещё находятся в app_data.schoolpoint_migration_provenance. Rollback не очистил провенанс.';
    END IF;

    -- 3.3 Flyway history verification (V-03)
    -- Проверяет только наличие ровно одной успешной записи V9001.
    -- Полная неизменность записи Flyway не утверждается: исходные значения полей
    -- Flyway не сохраняются ни в baseline, ни в артефакте.
    SELECT COUNT(*) INTO v_flyway_success_count
    FROM app_data.flyway_schema_history
    WHERE version = '9001' AND success = true;

    IF v_flyway_success_count <> 1 THEN
        RAISE EXCEPTION 'POSTROLLBACK NO-GO: Запись Flyway history для V9001 (success=true) отсутствует или некорректна (количество: %). Ожидается ровно одна успешная запись.', v_flyway_success_count;
    END IF;
END;
$$;

COMMIT;

-- ============================================================
-- Phase 4: Final verification summary (outside transaction)
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE 'POSTROLLBACK VERIFY GO: Состояние после rollback V9001 соответствует baseline.';
    RAISE NOTICE '  - Метаданные артефакта верификации: корректны (migration_version, rollback_outcome, rollback_script_version, source_table, captured_at, artifact_created_by, rollback_transaction_started_at/by)';
    RAISE NOTICE '  - Индексы и ограничения: соответствуют baseline (отсутствие/наличие по исходному признаку)';
    RAISE NOTICE '  - Колонки token_hash и hash_key_id: проверены существование и состояние NOT NULL для колонок, существовавших до миграции';
    RAISE NOTICE '  - Базовая запись: взята из app_data.rollback_verify_artifact (не читается удаленная migration_rollback_state)';
    RAISE NOTICE '  - Baseline и provenance очищены';
    RAISE NOTICE '  - Flyway история V9001 с success=true сохранена (наличие одной успешной записи)';
END;
$$;
