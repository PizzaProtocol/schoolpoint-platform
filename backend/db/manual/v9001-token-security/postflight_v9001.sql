\set ON_ERROR_STOP on

DO $$
DECLARE
    v_idx_valid BOOLEAN;
    v_chk_format_valid BOOLEAN;
    v_chk_format_def TEXT;
    v_chk_format_def_expected TEXT := 'CHECK (token_hash ~ ''^[a-f0-9]{64}$''::text)';
    v_col_token_hash_not_null BOOLEAN;
    v_col_hash_key_id_not_null BOOLEAN;
    v_col_token_hash_exists BOOLEAN;
    v_col_hash_key_id_exists BOOLEAN;
BEGIN
    -- 0. Проверка существования целевых столбцов (исключаем dropped, attnum > 0)
    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass 
          AND attname = 'token_hash'
          AND NOT attisdropped
          AND attnum > 0
    ) INTO v_col_token_hash_exists;

    IF NOT v_col_token_hash_exists THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Столбец token_hash не найден в app_data.invitations.';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'app_data.invitations'::regclass 
          AND attname = 'hash_key_id'
          AND NOT attisdropped
          AND attnum > 0
    ) INTO v_col_hash_key_id_exists;

    IF NOT v_col_hash_key_id_exists THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Столбец hash_key_id не найден в app_data.invitations.';
    END IF;

    -- 1. Проверка атрибута NOT NULL для столбцов
    SELECT attnotnull INTO v_col_token_hash_not_null
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass 
      AND attname = 'token_hash'
      AND NOT attisdropped
      AND attnum > 0;

    IF NOT v_col_token_hash_not_null THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Столбец token_hash не имеет атрибута NOT NULL.';
    END IF;

    SELECT attnotnull INTO v_col_hash_key_id_not_null
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass 
      AND attname = 'hash_key_id'
      AND NOT attisdropped
      AND attnum > 0;

    IF NOT v_col_hash_key_id_not_null THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Столбец hash_key_id не имеет атрибута NOT NULL.';
    END IF;

    -- 2. Проверка UNIQUE индекса: строгая привязка к app_data.invitations, полная структура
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
          AND array_length(i.indkey, 1) = 1
          AND i.indnkeyatts = 1
          AND i.indnatts = 1
    ) INTO v_idx_valid;

    IF NOT v_idx_valid THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Индекс uk_invitations_token_hash отсутствует, невалиден, не готов, не уникален, частичен, построен не по token_hash, не привязан к app_data.invitations или имеет выражения.';
    END IF;

    -- 3. Проверка CHECK-ограничения на формат token_hash
    -- Точное сравнение нормализованного определения
    SELECT convalidated, pg_get_constraintdef(oid) 
    INTO v_chk_format_valid, v_chk_format_def
    FROM pg_constraint
    WHERE connamespace = 'app_data'::regnamespace
      AND conrelid = 'app_data.invitations'::regclass
      AND conname = 'chk_invitations_token_hash_format'
      AND contype = 'c';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Ограничение chk_invitations_token_hash_format не найдено в pg_constraint для app_data.invitations.';
    END IF;

    IF NOT v_chk_format_valid THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Ограничение chk_invitations_token_hash_format не прошло валидацию (convalidated = false).';
    END IF;

    -- Точное сравнение нормализованного определения
    IF v_chk_format_def <> v_chk_format_def_expected THEN
        RAISE EXCEPTION 'POST-FLIGHT NO-GO: Ограничение chk_invitations_token_hash_format имеет неверное определение. Ожидалось: %. Получено: %', v_chk_format_def_expected, v_chk_format_def;
    END IF;

    RAISE NOTICE 'POST-FLIGHT GO: Миграция V9001 успешно применена и верифицирована.';
END
$$;