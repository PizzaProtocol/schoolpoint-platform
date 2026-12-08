\set ON_ERROR_STOP on

DO $$
DECLARE
    -- Data quality checks
    v_null_hash_count INT;
    v_null_key_count INT;
    v_dup_count INT;
    v_invalid_format_count INT;
    v_invalid_key_count INT;
    v_nonpositive_key_count INT;
    
    -- Schema state checks
    v_idx_exists BOOLEAN;
    v_v9001_success_exists BOOLEAN;
    v_v9001_failed_exists BOOLEAN;
    v_history_exists BOOLEAN;
    v_hash_key_registry_exists BOOLEAN;
    v_invitations_exists BOOLEAN;
    v_token_hash_exists BOOLEAN;
    v_hash_key_id_exists BOOLEAN;
    v_token_hash_type TEXT;
    v_hash_key_id_type TEXT;
    v_key_id_type TEXT;
    
    -- hash_key_registry structure
    v_key_id_not_null BOOLEAN;
    v_key_id_is_pk BOOLEAN;
    v_key_id_is_single_col_unique BOOLEAN;
    v_key_id_is_single_col_pk BOOLEAN;
    
    -- Write isolation checks
    v_active_writers INT;
    v_table_locks INT;
    
    -- Provenance capture (for Rollback) - read-only, no DDL
    v_idx_existed_before BOOLEAN;
    v_chk_format_existed_before BOOLEAN;
    v_chk_format_def_before TEXT;
    v_token_hash_not_null_before BOOLEAN;
    v_hash_key_id_not_null_before BOOLEAN;
    v_token_hash_existed_before BOOLEAN;
    v_hash_key_id_existed_before BOOLEAN;
BEGIN
    -- ============================================================
    -- 0. WRITE FREEZE VALIDATION
    -- ============================================================
    
    -- 0.1 Check for active writers on app_data.invitations
    -- WARNING: This is a HEURISTIC check. It does NOT prove absence of writers.
    -- Full write freeze requires EXTERNAL procedural stop of ALL application instances.
    SELECT count(*) INTO v_active_writers
    FROM pg_stat_activity
    WHERE datname = current_database()
      AND pid <> pg_backend_pid()
      AND usename IN ('app_user', 'api_user', 'migration_user')
      AND state IN ('active', 'idle in transaction', 'idle in transaction (aborted)')
      AND (query ILIKE '%invitations%' OR query = '');
    
    IF v_active_writers > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены активные соединения с правами записи в app_data.invitations (количество: %). Остановите ВСЕ экземпляры приложения перед продолжением.', v_active_writers;
    END IF;
    
    -- 0.2 Check for granted locks on target table (granted = true only)
    -- WARNING: This detects currently HELD locks. It does NOT prove absence of writers.
    SELECT count(*) INTO v_table_locks
    FROM pg_locks l
    JOIN pg_class c ON l.relation = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data'
      AND c.relname = 'invitations'
      AND l.mode IN ('RowExclusiveLock', 'ShareUpdateExclusiveLock', 'ShareRowExclusiveLock', 'ExclusiveLock', 'AccessExclusiveLock')
      AND l.granted = true
      AND l.pid <> pg_backend_pid();
    
    IF v_table_locks > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены выданные блокировки на таблице app_data.invitations (количество: %).', v_table_locks;
    END IF;
    
    -- ============================================================
    -- 1. MIGRATION HISTORY CHECKS
    -- ============================================================
    
    -- 1.1 Check Flyway history table exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'flyway_schema_history'
    ) INTO v_history_exists;

    IF NOT v_history_exists THEN
        RAISE EXCEPTION 'NO-GO: Таблица истории миграций app_data.flyway_schema_history не найдена.';
    END IF;

    -- 1.2 State A: V9001 not in history at all (no row)
    -- 1.3 State B: V9001 with success = false
    -- 1.4 State C: V9001 with success = true
    SELECT EXISTS (
        SELECT 1 FROM app_data.flyway_schema_history 
        WHERE version = '9001' AND success = true
    ) INTO v_v9001_success_exists;
    
    IF v_v9001_success_exists THEN
        RAISE EXCEPTION 'NO-GO: Миграция V9001 уже успешно применена ранее (State C).';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM app_data.flyway_schema_history 
        WHERE version = '9001' AND success = false
    ) INTO v_v9001_failed_exists;

    IF v_v9001_failed_exists THEN
        RAISE EXCEPTION 'NO-GO: Обнаружена неудачная попытка миграции V9001 (State B). Требуется flyway repair.';
    END IF;
    
    -- ============================================================
    -- 2. TARGET TABLE EXISTENCE AND STRUCTURE
    -- ============================================================
    
    -- 2.1 Check app_data.invitations exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'invitations'
    ) INTO v_invitations_exists;
    
    IF NOT v_invitations_exists THEN
        RAISE EXCEPTION 'NO-GO: Таблица app_data.invitations не найдена.';
    END IF;
    
    -- 2.2 Check token_hash column exists and type
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'invitations' AND column_name = 'token_hash'
    ) INTO v_token_hash_exists;
    
    IF NOT v_token_hash_exists THEN
        RAISE EXCEPTION 'NO-GO: Столбец token_hash не найден в app_data.invitations.';
    END IF;
    
    SELECT data_type INTO v_token_hash_type
    FROM information_schema.columns
    WHERE table_schema = 'app_data' AND table_name = 'invitations' AND column_name = 'token_hash';
    
    IF v_token_hash_type NOT IN ('character varying', 'varchar', 'text') THEN
        RAISE EXCEPTION 'NO-GO: Столбец token_hash имеет несовместимый тип: %. Ожидается varchar/text.', v_token_hash_type;
    END IF;
    
    -- 2.3 Check hash_key_id column exists and type
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'invitations' AND column_name = 'hash_key_id'
    ) INTO v_hash_key_id_exists;
    
    IF NOT v_hash_key_id_exists THEN
        RAISE EXCEPTION 'NO-GO: Столбец hash_key_id не найден в app_data.invitations.';
    END IF;
    
    SELECT data_type INTO v_hash_key_id_type
    FROM information_schema.columns
    WHERE table_schema = 'app_data' AND table_name = 'invitations' AND column_name = 'hash_key_id';
    
    IF v_hash_key_id_type NOT IN ('integer', 'int4', 'bigint', 'int8', 'smallint', 'int2') THEN
        RAISE EXCEPTION 'NO-GO: Столбец hash_key_id имеет несовместимый тип: %. Ожидается integer.', v_hash_key_id_type;
    END IF;
    
    -- ============================================================
    -- 3. DATA QUALITY CHECKS
    -- ============================================================
    
    -- 3.1 NULL token_hash
    SELECT COUNT(*) INTO v_null_hash_count FROM app_data.invitations WHERE token_hash IS NULL;
    IF v_null_hash_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены записи с NULL token_hash (количество: %)', v_null_hash_count;
    END IF;

    -- 3.2 NULL hash_key_id
    SELECT COUNT(*) INTO v_null_key_count FROM app_data.invitations WHERE hash_key_id IS NULL;
    IF v_null_key_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены записи с NULL hash_key_id (количество: %)', v_null_key_count;
    END IF;

    -- 3.3 hash_key_id > 0
    SELECT COUNT(*) INTO v_nonpositive_key_count FROM app_data.invitations WHERE hash_key_id <= 0;
    IF v_nonpositive_key_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены записи с hash_key_id <= 0 (количество: %)', v_nonpositive_key_count;
    END IF;

    -- ============================================================
    -- 4. hash_key_registry VALIDATION
    -- ============================================================
    
    -- 4.1 Check table exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'hash_key_registry'
    ) INTO v_hash_key_registry_exists;

    IF NOT v_hash_key_registry_exists THEN
        RAISE EXCEPTION 'NO-GO: Справочник app_data.hash_key_registry не найден. Требуется Task 2.3.';
    END IF;

    -- 4.2 Check key_id column NOT NULL
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'hash_key_registry' AND column_name = 'key_id' AND is_nullable = 'NO'
    ) INTO v_key_id_not_null;

    IF NOT v_key_id_not_null THEN
        RAISE EXCEPTION 'NO-GO: Столбец key_id в app_data.hash_key_registry не имеет NOT NULL.';
    END IF;

    -- 4.3 Check key_id type compatibility with invitations.hash_key_id
    SELECT data_type INTO v_key_id_type
    FROM information_schema.columns
    WHERE table_schema = 'app_data' AND table_name = 'hash_key_registry' AND column_name = 'key_id';

    IF v_key_id_type <> v_hash_key_id_type THEN
        RAISE EXCEPTION 'NO-GO: Тип key_id в hash_key_registry (%) не совпадает с типом hash_key_id в invitations (%).', v_key_id_type, v_hash_key_id_type;
    END IF;

    -- 4.4 Check key_id is PRIMARY KEY (exact structure via pg_constraint)
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'app_data'
          AND t.relname = 'hash_key_registry'
          AND c.contype = 'p'
    ) INTO v_key_id_is_pk;

    -- 4.5 Check key_id is UNIQUE (if not PK)
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE n.nspname = 'app_data'
          AND t.relname = 'hash_key_registry'
          AND c.contype = 'u'
          AND a.attname = 'key_id'
          AND array_length(c.conkey, 1) = 1
    ) INTO v_key_id_is_single_col_unique;

    -- 4.6 Check PK is single-column on key_id
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE n.nspname = 'app_data'
          AND t.relname = 'hash_key_registry'
          AND c.contype = 'p'
          AND a.attname = 'key_id'
          AND array_length(c.conkey, 1) = 1
    ) INTO v_key_id_is_single_col_pk;

    IF NOT v_key_id_is_pk AND NOT v_key_id_is_single_col_unique THEN
        RAISE EXCEPTION 'NO-GO: Столбец key_id в app_data.hash_key_registry не является PRIMARY KEY или одностолбцовым UNIQUE.';
    END IF;

    IF v_key_id_is_pk AND NOT v_key_id_is_single_col_pk THEN
        RAISE EXCEPTION 'NO-GO: PRIMARY KEY в app_data.hash_key_registry составной. key_id должен быть единственным столбцом PK.';
    END IF;

    -- 4.7 Validate all hash_key_id values exist in registry
    SELECT COUNT(*) INTO v_invalid_key_count 
    FROM app_data.invitations i
    LEFT JOIN app_data.hash_key_registry k ON i.hash_key_id = k.key_id
    WHERE k.key_id IS NULL;
    
    IF v_invalid_key_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены записи с недопустимым hash_key_id (количество: %). Сверьте с Task 2.3.', v_invalid_key_count;
    END IF;

    -- ============================================================
    -- 5. DUPLICATE AND FORMAT CHECKS
    -- ============================================================
    
    -- 5.1 Duplicate token_hash
    SELECT COUNT(*) INTO v_dup_count FROM (
        SELECT token_hash FROM app_data.invitations 
        GROUP BY token_hash HAVING COUNT(*) > 1
    ) sub;
    IF v_dup_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены дубликаты token_hash (групп с дублями: %)', v_dup_count;
    END IF;

    -- 5.2 token_hash format
    SELECT COUNT(*) INTO v_invalid_format_count 
    FROM app_data.invitations
    WHERE token_hash !~ '^[a-f0-9]{64}$';
    IF v_invalid_format_count > 0 THEN
        RAISE EXCEPTION 'NO-GO: Обнаружены записи с некорректным форматом token_hash (количество: %)', v_invalid_format_count;
    END IF;

    -- ============================================================
    -- 6. TARGET INDEX ABSENCE
    -- ============================================================
    
    SELECT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'app_data' AND indexname = 'uk_invitations_token_hash'
    ) INTO v_idx_exists;
    
    IF v_idx_exists THEN
        RAISE EXCEPTION 'NO-GO: Индекс uk_invitations_token_hash уже существует в схеме app_data.';
    END IF;

    -- ============================================================
    -- 7. PROVENANCE CAPTURE FOR ROLLBACK (READ-ONLY)
    -- ============================================================
    -- WARNING: This does NOT create any tables. Baseline capture must be
    -- performed by a SEPARATE controlled step BEFORE running Pre-flight.
    -- If app_data.migration_rollback_state does not exist, this will fail.
    
    -- 7.1 Capture index existence
    SELECT EXISTS (
        SELECT 1 FROM pg_index i
        JOIN pg_class c ON i.indexrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'app_data' 
          AND c.relname = 'uk_invitations_token_hash'
    ) INTO v_idx_existed_before;

    -- 7.2 Capture CHECK constraint existence and definition
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE connamespace = 'app_data'::regnamespace
          AND conrelid = 'app_data.invitations'::regclass
          AND conname = 'chk_invitations_token_hash_format'
          AND contype = 'c'
    ) INTO v_chk_format_existed_before;

    IF v_chk_format_existed_before THEN
        SELECT pg_get_constraintdef(oid) INTO v_chk_format_def_before
        FROM pg_constraint
        WHERE connamespace = 'app_data'::regnamespace
          AND conrelid = 'app_data.invitations'::regclass
          AND conname = 'chk_invitations_token_hash_format'
          AND contype = 'c';
    END IF;

    -- 7.3 Capture NOT NULL state
    SELECT attnotnull INTO v_token_hash_not_null_before
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'token_hash' AND NOT attisdropped AND attnum > 0;

    SELECT attnotnull INTO v_hash_key_id_not_null_before
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'hash_key_id' AND NOT attisdropped AND attnum > 0;

    -- 7.4 Capture column existence
    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'token_hash' AND NOT attisdropped AND attnum > 0
    ) INTO v_token_hash_existed_before;

    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass AND attname = 'hash_key_id' AND NOT attisdropped AND attnum > 0
    ) INTO v_hash_key_id_existed_before;

    -- 7.5 Save to migration_rollback_state table (REQUIRES TABLE TO EXIST)
    -- If table doesn't exist, this will raise an exception - which is CORRECT.
    -- Baseline must be captured by a separate controlled step.
    DECLARE
        v_baseline_inserted BIGINT;
    BEGIN
        INSERT INTO app_data.migration_rollback_state (
            migration_version,
            idx_existed_before,
            chk_format_existed_before,
            chk_format_def_before,
            token_hash_not_null_before,
            hash_key_id_not_null_before,
            token_hash_existed_before,
            hash_key_id_existed_before,
            captured_at
        ) VALUES (
            '9001',
            v_idx_existed_before,
            v_chk_format_existed_before,
            v_chk_format_def_before,
            v_token_hash_not_null_before,
            v_hash_key_id_not_null_before,
            v_token_hash_existed_before,
            v_hash_key_id_existed_before,
            now()
        )
        ON CONFLICT (migration_version) DO NOTHING; -- NEVER overwrite baseline

        GET DIAGNOSTICS v_baseline_inserted = ROW_COUNT;

        IF v_baseline_inserted <> 1 THEN
            RAISE EXCEPTION 'NO-GO: Baseline для V9001 уже существует в migration_rollback_state либо не был создан текущим запуском. Повторный Pre-flight не перезаписывает baseline. Требуется ручной разбор.';
        END IF;
    END;

    RAISE NOTICE 'GO: Все предварительные проверки Pre-flight пройдены. Baseline создан, снимок состояния объектов до миграции зафиксирован.';
END
$$;