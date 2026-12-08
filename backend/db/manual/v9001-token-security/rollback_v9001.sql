-- rollback_v9001.sql — RUN ONLY AFTER ALL CONFIRMATIONS ABOVE
-- State C: Successful Migration Rollback (Manual DBA Action)
-- Supported PostgreSQL version: 17.6 ONLY (server_version_num = 170006).
-- All other versions, including other PostgreSQL 17 minor releases, are rejected.
-- Prerequisites:
-- - V9001 was the LAST applied migration (checked via installed_rank)
-- - Application is STILL STOPPED
-- - DBA approves rollback
-- - Provenance verified: objects did NOT exist before V9001
-- - Original NOT NULL state confirmed: columns were nullable before V9001
-- - OID provenance verified: current OIDs match saved provenance records
-- - ALL CHECKS AND DROP EXECUTE IN SINGLE TRANSACTION WITH LOCK

BEGIN;

-- Version guard: reject any PostgreSQL version other than 17.6.
-- Must execute before any destructive operation (DROP, ALTER, DELETE)
-- and before any rollback state mutation.
DO $$
DECLARE
    v_server_version_num INT;
BEGIN
    SELECT current_setting('server_version_num')::INT INTO v_server_version_num;

    IF v_server_version_num <> 170006 THEN
        RAISE EXCEPTION
            'ROLLBACK ABORTED: V9001 Rollback supports only PostgreSQL 17.6 (server_version_num = 170006). Actual server version: %. Rejecting all other versions including other PostgreSQL 17 minor releases.',
            v_server_version_num;
    END IF;
END;
$$;

-- LOCK таблицы сразу в начале транзакции для предотвращения замены объектов между проверкой и DROP
LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE;

-- Блокировка истории Flyway для предотвращения параллельной регистрации новых миграций
LOCK TABLE app_data.flyway_schema_history IN ACCESS EXCLUSIVE MODE;

-- 1. Проверка: успешная запись V9001 в flyway_schema_history ровно одна (State C)
DO $$
DECLARE
    v_v9001_count INT;
    v_v9001_rank INT;
    v_subsequent_count INT;
BEGIN
    SELECT COUNT(*) INTO v_v9001_count
    FROM app_data.flyway_schema_history
    WHERE version = '9001' AND success = true;
    
    IF v_v9001_count <> 1 THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Ожидается ровно одна успешная запись V9001, найдено: %', v_v9001_count;
    END IF;
    
    SELECT installed_rank INTO v_v9001_rank
    FROM app_data.flyway_schema_history
    WHERE version = '9001' AND success = true;
    
    SELECT COUNT(*) INTO v_subsequent_count
    FROM app_data.flyway_schema_history
    WHERE installed_rank > v_v9001_rank
    AND success = true;
    
    IF v_subsequent_count > 0 THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Обнаружены последующие успешные миграции (installed_rank > %). Откат V9001 запрещен.', v_v9001_rank;
    END IF;
END;
$$;

-- 2. PROVENANCE VERIFICATION + ORIGINAL STATE CHECK + DROP В ОДНОЙ ТРАНЗАКЦИИ
DO $$
DECLARE
    -- Current state
    v_idx_valid BOOLEAN;
    v_chk_format_valid BOOLEAN;
    v_chk_format_def TEXT;
    v_col_token_hash_not_null BOOLEAN;
    v_col_hash_key_id_not_null BOOLEAN;
    v_token_hash_attnum INT;
    v_hash_key_id_attnum INT;
    
    -- Captured original state (from Pre-flight baseline)
    v_idx_existed_before BOOLEAN;
    v_chk_format_existed_before BOOLEAN;
    v_chk_format_def_before TEXT;
    v_token_hash_not_null_before BOOLEAN;
    v_hash_key_id_not_null_before BOOLEAN;
    v_token_hash_existed_before BOOLEAN;
    v_hash_key_id_existed_before BOOLEAN;
    v_captured_at TIMESTAMPTZ;
    
    -- OID provenance from V9001 migration
    v_prov_idx_oid OID;
    v_prov_idx_owner OID;
    v_prov_idx_attrelid OID;
    v_prov_chk_oid OID;
    v_prov_chk_owner OID;
    v_prov_tbl_oid OID;
    v_prov_tbl_owner OID;
    v_prov_token_hash_attnum INT;
    v_prov_hash_key_id_attnum INT;
    v_prov_hk_tbl_oid OID;
    v_prov_hk_tbl_owner OID;
    
    -- Current OIDs
    v_curr_idx_oid OID;
    v_curr_idx_owner OID;
    v_curr_idx_attrelid OID;
    v_curr_chk_oid OID;
    v_curr_chk_owner OID;
    v_curr_tbl_oid OID;
    v_curr_tbl_owner OID;
    v_curr_token_hash_attnum INT;
    v_curr_hash_key_id_attnum INT;
    
    v_rollback_state_exists BOOLEAN;
    v_provenance_table_exists BOOLEAN;
    v_row_count BIGINT;
BEGIN
    -- 2.1 Verify rollback state table exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'migration_rollback_state'
    ) INTO v_rollback_state_exists;

    IF NOT v_rollback_state_exists THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Таблица app_data.migration_rollback_state не найдена. Baseline не захвачен. Происхождение не подтверждено.';
    END IF;

    -- 2.2 Verify provenance table exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'schoolpoint_migration_provenance'
    ) INTO v_provenance_table_exists;

    IF NOT v_provenance_table_exists THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Таблица app_data.schoolpoint_migration_provenance не найдена. Провенанс не зафиксирован. Происхождение не подтверждено.';
    END IF;

    -- 2.3 Read captured original state (baseline)
    SELECT 
        idx_existed_before,
        chk_format_existed_before,
        chk_format_def_before,
        token_hash_not_null_before,
        hash_key_id_not_null_before,
        token_hash_existed_before,
        hash_key_id_existed_before,
        captured_at
    INTO STRICT
        v_idx_existed_before,
        v_chk_format_existed_before,
        v_chk_format_def_before,
        v_token_hash_not_null_before,
        v_hash_key_id_not_null_before,
        v_token_hash_existed_before,
        v_hash_key_id_existed_before,
        v_captured_at
    FROM app_data.migration_rollback_state
    WHERE migration_version = '9001'
    FOR UPDATE;

    -- RB-09: NULL checks for baseline boolean fields (NOT NULL by schema, but defend against runtime NULL)
    IF v_idx_existed_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле idx_existed_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;
    IF v_chk_format_existed_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле chk_format_existed_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;
    IF v_token_hash_not_null_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле token_hash_not_null_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;
    IF v_hash_key_id_not_null_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле hash_key_id_not_null_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;
    IF v_token_hash_existed_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле token_hash_existed_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;
    IF v_hash_key_id_existed_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline поле hash_key_id_existed_before для V9001 имеет значение NULL. Контракт baseline нарушен. Происхождение не подтверждено.';
    END IF;

    -- RB-09: chk_format_def_before семантика:
    -- Если constraint существовал до V9001 (chk_format_existed_before = TRUE), то chk_format_def_before содержит определение.
    -- Если constraint не существовал (chk_format_existed_before = FALSE), то chk_format_def_before = NULL (не применялся).
    -- Проверка согласованности: TRUE без определения — ошибка контракта.
    IF v_chk_format_existed_before AND v_chk_format_def_before IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline несоответствие: chk_format_existed_before = TRUE, но chk_format_def_before = NULL. Определение constraint должно быть зафиксировано.';
    END IF;
    IF NOT v_chk_format_existed_before AND v_chk_format_def_before IS NOT NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Baseline несоответствие: chk_format_existed_before = FALSE, но chk_format_def_before заполнен. Определение constraint не должно существовать.';
    END IF;

    -- 2.4 Read saved OID provenance from V9001 migration
    SELECT object_oid, object_owner, attrelid INTO STRICT v_prov_idx_oid, v_prov_idx_owner, v_prov_idx_attrelid
    FROM app_data.schoolpoint_migration_provenance
    WHERE migration_id = '9001' AND object_kind = 'INDEX' AND object_name = 'uk_invitations_token_hash'
    FOR UPDATE;

    -- RB-10: NULL checks for index provenance
    IF v_prov_idx_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс индекса: object_oid = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_idx_owner IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс индекса: object_owner = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_idx_attrelid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс индекса: attrelid = NULL. Объект не может быть проверен.';
    END IF;

    SELECT object_oid, object_owner INTO STRICT v_prov_chk_oid, v_prov_chk_owner
    FROM app_data.schoolpoint_migration_provenance
    WHERE migration_id = '9001' AND object_kind = 'CONSTRAINT' AND object_name = 'chk_invitations_token_hash_format'
    FOR UPDATE;

    -- RB-10: NULL checks for constraint provenance
    IF v_prov_chk_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс ограничения: object_oid = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_chk_owner IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс ограничения: object_owner = NULL. Объект не может быть проверен.';
    END IF;

    SELECT object_oid, object_owner, attnum INTO STRICT v_prov_tbl_oid, v_prov_tbl_owner, v_prov_token_hash_attnum
    FROM app_data.schoolpoint_migration_provenance
    WHERE migration_id = '9001' AND object_kind = 'COLUMN_NOT_NULL' AND object_name = 'invitations.token_hash'
    FOR UPDATE;

    -- RB-10: NULL checks for column token_hash provenance
    IF v_prov_tbl_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки token_hash: object_oid = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_tbl_owner IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки token_hash: object_owner = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_token_hash_attnum IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки token_hash: attnum = NULL. Объект не может быть проверен.';
    END IF;

    SELECT object_oid, object_owner, attnum INTO STRICT v_prov_hk_tbl_oid, v_prov_hk_tbl_owner, v_prov_hash_key_id_attnum
    FROM app_data.schoolpoint_migration_provenance
    WHERE migration_id = '9001' AND object_kind = 'COLUMN_NOT_NULL' AND object_name = 'invitations.hash_key_id'
    FOR UPDATE;

    -- RB-10: NULL checks for column hash_key_id provenance
    IF v_prov_hk_tbl_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки hash_key_id: object_oid = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_hk_tbl_owner IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки hash_key_id: object_owner = NULL. Объект не может быть проверен.';
    END IF;
    IF v_prov_hash_key_id_attnum IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Провенанс колонки hash_key_id: attnum = NULL. Объект не может быть проверен.';
    END IF;

    -- ============= VERIFICATION PHASE =============

    -- 2.5 Verify index provenance: OID match + structure
    SELECT c.oid, c.relowner, i.indrelid INTO v_curr_idx_oid, v_curr_idx_owner, v_curr_idx_attrelid
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    JOIN pg_index i ON i.indexrelid = c.oid
    WHERE n.nspname = 'app_data' 
      AND c.relname = 'uk_invitations_token_hash';

    IF v_curr_idx_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Индекс uk_invitations_token_hash не найден. Происхождение не подтверждено.';
    END IF;

    -- OID MATCH CHECK - strong provenance
    IF v_curr_idx_oid IS DISTINCT FROM v_prov_idx_oid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: OID индекса uk_invitations_token_hash не совпадает с провенансом (текущий: %, сохранённый: %). Объект мог быть пересоздан. Удаление запрещено.', v_curr_idx_oid, v_prov_idx_oid;
    END IF;

    IF v_curr_idx_owner IS DISTINCT FROM v_prov_idx_owner THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Владелец индекса uk_invitations_token_hash не совпадает с провенансом (текущий: %, сохранённый: %). Удаление запрещено.', v_curr_idx_owner, v_prov_idx_owner;
    END IF;

    -- attrelid match: индекс принадлежит той же таблице, что зафиксировано в провенансе
    IF v_curr_idx_attrelid <> v_prov_idx_attrelid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Индекс uk_invitations_token_hash принадлежит другой таблице (текущий attrelid: %, сохранённый: %). Объект мог быть пересоздан. Удаление запрещено.', v_curr_idx_attrelid, v_prov_idx_attrelid;
    END IF;

    -- Structure check
    SELECT EXISTS (
        SELECT 1 FROM pg_index i
        JOIN pg_class c ON i.indexrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE n.nspname = 'app_data' 
          AND c.relname = 'uk_invitations_token_hash'
          AND i.indrelid = 'app_data.invitations'::regclass
          AND i.indisvalid = true
          AND i.indisready = true
          AND i.indisunique = true
          AND i.indpred IS NULL
          AND a.attname = 'token_hash'
          AND i.indnkeyatts = 1
          AND i.indnatts = 1
    ) INTO v_idx_valid;
    
    IF NOT v_idx_valid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Индекс uk_invitations_token_hash не соответствует ожидаемой структуре V9001. Происхождение не подтверждено.';
    END IF;

    -- Check baseline: index must NOT have existed before V9001
    IF v_idx_existed_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Индекс uk_invitations_token_hash существовал ДО V9001 (Baseline зафиксировал true). Удаление запрещено — это сломает предварительное состояние.';
    END IF;

    -- ============= CHECK CONSTRAINT =============

    SELECT con.oid, rel.relowner INTO v_curr_chk_oid, v_curr_chk_owner
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE con.conrelid = 'app_data.invitations'::regclass
      AND con.conname = 'chk_invitations_token_hash_format'
      AND con.contype = 'c';

    IF v_curr_chk_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format не найдено. Происхождение не подтверждено.';
    END IF;

    -- OID MATCH
    IF v_curr_chk_oid IS DISTINCT FROM v_prov_chk_oid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: OID ограничения chk_invitations_token_hash_format не совпадает с провенансом (текущий: %, сохранённый: %). Объект мог быть пересоздан. Удаление запрещено.', v_curr_chk_oid, v_prov_chk_oid;
    END IF;

    -- Owner check: владелец констрейнта = владелец таблицы (conrelid)
    IF v_curr_chk_owner IS DISTINCT FROM v_prov_chk_owner THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Владелец таблицы ограничения chk_invitations_token_hash_format не совпадает с провенансом (текущий: %, сохранённый: %). Удаление запрещено.', v_curr_chk_owner, v_prov_chk_owner;
    END IF;

    -- Definition check
    SELECT convalidated, pg_get_constraintdef(oid) 
    INTO v_chk_format_valid, v_chk_format_def
    FROM pg_constraint
    WHERE connamespace = 'app_data'::regnamespace
      AND conrelid = 'app_data.invitations'::regclass
      AND conname = 'chk_invitations_token_hash_format'
      AND contype = 'c';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format не найдено. Происхождение не подтверждено.';
    END IF;

    IF NOT v_chk_format_valid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format невалидно. Происхождение не подтверждено.';
    END IF;

    -- Definition check: use saved baseline definition when available.
    -- Для V9001 chk_format_def_before всегда NULL (constraint создан самой миграцией V9001,
    -- не существовал до неё), поэтому сравниваем с определением из миграции V9001.
    -- Жёсткая строка взята из определения в V9001__constrain_token_hash.sql,
    -- а не является предполагаемым вариантом.
    IF v_chk_format_def_before IS NOT NULL THEN
        IF v_chk_format_def IS DISTINCT FROM v_chk_format_def_before THEN
            RAISE EXCEPTION 'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format имеет определение %, не совпадающее с сохранённым baseline: %. Происхождение не подтверждено.', v_chk_format_def, v_chk_format_def_before;
        END IF;
    ELSE
        -- Нет сохранённого baseline определения (constraint создан миграцией V9001).
        -- Сравниваем с подтверждённым представлением PostgreSQL 17.6.
        -- PG14–18 compatibility НЕ подтверждена.
        IF v_chk_format_def IS NULL THEN
            RAISE EXCEPTION
                'ROLLBACK ABORTED: Не удалось получить определение chk_invitations_token_hash_format. Происхождение не подтверждено.';
        END IF;

        IF v_chk_format_def IS DISTINCT FROM 'CHECK ((token_hash ~ ''^[a-f0-9]{64}$''::text))' THEN
            RAISE EXCEPTION
                'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format имеет недопустимое определение: %. Ожидается представление PostgreSQL 17.6. Происхождение не подтверждено.',
                v_chk_format_def;
        END IF;
    END IF;

    -- Check baseline: constraint must NOT have existed before V9001
    IF v_chk_format_existed_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Ограничение chk_invitations_token_hash_format существовало ДО V9001 (Baseline зафиксировал true). Удаление запрещено — это сломает предварительное состояние.';
    END IF;

    -- ============= TABLE & NOT NULL COLUMNS =============

    SELECT c.oid, c.relowner INTO v_curr_tbl_oid, v_curr_tbl_owner
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF v_curr_tbl_oid IS NULL THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Таблица invitations не найдена. Происхождение не подтверждено.';
    END IF;

    IF v_curr_tbl_oid IS DISTINCT FROM v_prov_tbl_oid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: OID таблицы invitations не совпадает с провенансом (текущий: %, сохранённый: %). Таблица могла быть пересоздана. Удаление NOT NULL запрещено.', v_curr_tbl_oid, v_prov_tbl_oid;
    END IF;

    IF v_curr_tbl_owner IS DISTINCT FROM v_prov_tbl_owner THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Владелец таблицы invitations не совпадает с провенансом (текущий: %, сохранённый: %). Удаление NOT NULL запрещено.', v_curr_tbl_owner, v_prov_tbl_owner;
    END IF;

    -- NOT NULL state verification
    SELECT attnotnull, attnum INTO v_col_token_hash_not_null, v_token_hash_attnum
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'token_hash' AND NOT attisdropped AND attnum > 0;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Колонка token_hash не найдена в pg_attribute. Происхождение не подтверждено.';
    END IF;

    IF NOT v_col_token_hash_not_null THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Столбец token_hash не имеет NOT NULL. Происхождение не подтверждено.';
    END IF;

    -- Verify attnum matches provenance
    IF v_token_hash_attnum IS DISTINCT FROM v_prov_token_hash_attnum THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: attnum колонки token_hash не совпадает с провенансом (текущий: %, сохранённый: %). Колонка могла быть пересоздана. Удаление NOT NULL запрещено.', v_token_hash_attnum, v_prov_token_hash_attnum;
    END IF;

    -- ============= HASH_KEY_ID COLUMN =============

    SELECT attnotnull, attnum INTO v_col_hash_key_id_not_null, v_hash_key_id_attnum
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'hash_key_id' AND NOT attisdropped AND attnum > 0;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Колонка hash_key_id не найдена в pg_attribute. Происхождение не подтверждено.';
    END IF;

    IF NOT v_col_hash_key_id_not_null THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Столбец hash_key_id не имеет NOT NULL. Происхождение не подтверждено.';
    END IF;

    IF v_hash_key_id_attnum IS DISTINCT FROM v_prov_hash_key_id_attnum THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: attnum колонки hash_key_id не совпадает с провенансом (текущий: %, сохранённый: %). Колонка могла быть пересоздана. Удаление NOT NULL запрещено.', v_hash_key_id_attnum, v_prov_hash_key_id_attnum;
    END IF;

    -- RB-10: Verify hash_key_id column provenance OID and owner match actual table
    IF v_curr_tbl_oid IS DISTINCT FROM v_prov_hk_tbl_oid THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: OID таблицы invitations не совпадает с провенансом колонки hash_key_id (текущий: %, сохранённый: %). Объект мог быть пересоздан. Удаление NOT NULL запрещено.', v_curr_tbl_oid, v_prov_hk_tbl_oid;
    END IF;

    IF v_curr_tbl_owner IS DISTINCT FROM v_prov_hk_tbl_owner THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Владелец таблицы invitations не совпадает с провенансом колонки hash_key_id (текущий: %, сохранённый: %). Удаление NOT NULL запрещено.', v_curr_tbl_owner, v_prov_hk_tbl_owner;
    END IF;

    -- ============= BASELINE CHECKS =============
    -- Значения прочитаны один раз в секции 2.3; повторные чтения устранены для защиты от конкурентного изменения
    -- Проверки idx_existed_before и chk_format_existed_before уже выполнены выше
    -- (секции 2.5 и 2.2 соответственно). Проверяем оставшиеся поля.

    IF v_token_hash_not_null_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: token_hash имел NOT NULL до V9001 (Baseline зафиксировал true). Снимать NOT NULL запрещено — это сломает предварительное состояние.';
    END IF;

    IF v_hash_key_id_not_null_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: hash_key_id имел NOT NULL до V9001 (Baseline зафиксировал true). Снимать NOT NULL запрещено — это сломает предварительное состояние.';
    END IF;

    IF NOT v_token_hash_existed_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Колонка token_hash не существовала до V9001 (Baseline зафиксировал false). Удаление NOT NULL запрещено — колонка была создана самой миграцией V9001.';
    END IF;

    IF NOT v_hash_key_id_existed_before THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Колонка hash_key_id не существовала до V9001 (Baseline зафиксировал false). Удаление NOT NULL запрещено — колонка была создана самой миграцией V9001.';
    END IF;

    -- ============= EXECUTE DROP PHASE =============
    -- Все проверки пройдены, выполняем DROP в этой же транзакции

    -- Drop INDEX
    DROP INDEX app_data.uk_invitations_token_hash;

    -- Drop CONSTRAINT
    ALTER TABLE app_data.invitations DROP CONSTRAINT chk_invitations_token_hash_format;

    -- Conditional NOT NULL removal (only if was nullable before V9001)
    ALTER TABLE app_data.invitations ALTER COLUMN hash_key_id DROP NOT NULL;
    ALTER TABLE app_data.invitations ALTER COLUMN token_hash DROP NOT NULL;

    -- Clean migration rollback state
    -- Handoff: persist baseline values to verification artifact before the operational
    -- baseline row is deleted. This row survives the rollback commit and is read by
    -- postrollback_verify_v9001.sql in a separate psql session.
    INSERT INTO app_data.rollback_verify_artifact (
        migration_version,
        idx_existed_before,
        chk_format_existed_before,
        chk_format_def_before,
        token_hash_not_null_before,
        hash_key_id_not_null_before,
        token_hash_existed_before,
        hash_key_id_existed_before,
        captured_at,
        artifact_created_by,
        source_table,
        rollback_transaction_started_at,
        rollback_transaction_started_by,
        rollback_outcome,
        rollback_script_version
    ) VALUES (
        '9001',
        v_idx_existed_before,
        v_chk_format_existed_before,
        v_chk_format_def_before,
        v_token_hash_not_null_before,
        v_hash_key_id_not_null_before,
        v_token_hash_existed_before,
        v_hash_key_id_existed_before,
        v_captured_at,
        current_user,
        'app_data.migration_rollback_state',
        now(),
        current_user,
        'SUCCESS',
        '9001'
    );
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'ROLLBACK ABORTED: Handoff to verification artifact failed (ROW_COUNT = %).', v_row_count;
    END IF;

    DELETE FROM app_data.migration_rollback_state WHERE migration_version = '9001';
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'Очистка migration_rollback_state не удалась (ROW_COUNT = %).', v_row_count;
    END IF;

    -- Clean provenance table
    DELETE FROM app_data.schoolpoint_migration_provenance WHERE migration_id = '9001';
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 4 THEN
        RAISE EXCEPTION 'Очистка schoolpoint_migration_provenance не удалась: удалено % строк (ожидалось 4).', v_row_count;
    END IF;

    -- Flyway history НЕ удаляем автоматически — только отдельным подтверждением DBA

    -- Если дошли сюда — явный COMMIT в конце скрипта завершит транзакцию
END;
$$;

-- Все проверки и DROP выполнены успешно в одной транзакции под LOCK.
-- Явный COMMIT; завершает транзакцию. ВНИМАНИЕ: этот скрипт заканчивается явным COMMIT, не ROLLBACK!
COMMIT;

-- Уведомление о завершении выводится ПОСЛЕ COMMIT, чтобы оператор видел
-- подтверждение именно зафиксированной транзакции.
DO $$
BEGIN
    RAISE NOTICE 'ROLLBACK COMPLETED: OID-provenance verified, baseline verified, DROP executed, NOT NULL removed, migration_rollback_state and provenance cleaned. Flyway history record for V9001 remains — requires separate DBA confirmation for removal.';
END;
$$;