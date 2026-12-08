-- V9001__constrain_token_hash.sql
-- Цель: Добавление ограничений целостности на таблицу app_data.invitations
-- 
-- ПРОВЕНАНС (PROVENANCE):
-- Этот скрипт создаёт таблицу app_data.schoolpoint_migration_provenance
-- для фиксации сильных признаков происхождения объектов:
--   - OID объекта (pg_class.oid для индексов, pg_constraint.oid для констрейнтов)
--   - владелец объекта (relowner таблицы для индексов/констрейнтов, relowner таблицы для колонок)
--   - attnum колонки (для NOT NULL), attrelid (OID таблицы)
--   - маркер-комментарий 'schoolpoint:V9001:<id>'
-- Comment markers are supplementary audit metadata.
-- They provide an additional provenance signal but are not mandatory
-- conditions for authorizing DROP operations during rollback.
-- Слабые признаки (имя, наличие в baseline) НЕ являются основанием для удаления.
-- При NO-GO на Rollback: DBA должен вручную разобрать конфликт.
--
-- Идентичность объектов для provenance:
--   INDEX uk_invitations_token_hash: pg_class.oid, pg_class.relowner, indrelid
--   CONSTRAINT chk_invitations_token_hash_format: pg_constraint.oid, владелец = pg_class.relowner(conrelid)
--   COLUMN_NOT_NULL token_hash: attrelid (OID таблицы), pg_class.relowner, attnum, attname
--   COLUMN_NOT_NULL hash_key_id: attrelid (OID таблицы), pg_class.relowner, attnum, attname

-- ============================================================
-- 1. Таблица провенанса (создаётся/проверяется первой)
-- ============================================================

DO $$
DECLARE
    v_provenance_exists BOOLEAN;
    v_col_count INT;
    v_expected_cols TEXT := 'id,object_kind,object_schema,object_name,object_oid,object_owner,attrelid,attnum,migration_id,created_at,comment_marker';
    v_provenance_owner OID;
    v_migration_user_exists BOOLEAN;
BEGIN
    -- 1. Проверить существование таблицы
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'app_data' AND table_name = 'schoolpoint_migration_provenance'
    ) INTO v_provenance_exists;

    IF NOT v_provenance_exists THEN
        -- Создать таблицу с полной структурой
        CREATE TABLE app_data.schoolpoint_migration_provenance (
            id BIGSERIAL PRIMARY KEY,
            object_kind VARCHAR(30) NOT NULL,
            object_schema NAME NOT NULL,
            object_name NAME NOT NULL,
            object_oid OID NOT NULL,
            object_owner OID NOT NULL,
            attrelid OID,                 -- OID таблицы для колонок
            attnum INT,                   -- номер колонки для NOT NULL
            migration_id VARCHAR(20) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            comment_marker VARCHAR(100),
            UNIQUE (migration_id, object_kind, object_name)
        );
    ELSE
        -- Проверить структуру
        SELECT COUNT(*) INTO v_col_count
        FROM information_schema.columns
        WHERE table_schema = 'app_data' AND table_name = 'schoolpoint_migration_provenance';

        IF v_col_count <> 11 THEN
            RAISE EXCEPTION 'Таблица schoolpoint_migration_provenance имеет неверное число колонок: % (ожидается 11). Пересоздание запрещено.', v_col_count;
        END IF;

        -- Проверить владельца
        SELECT c.relowner INTO v_provenance_owner
        FROM pg_class c
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'app_data' AND c.relname = 'schoolpoint_migration_provenance';

        IF v_provenance_owner <> current_user THEN
            RAISE EXCEPTION 'Таблица schoolpoint_migration_provenance принадлежит другому пользователю (owner: %). Исправьте владельца перед миграцией.', v_provenance_owner;
        END IF;

        -- Проверить ACL
        IF EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE n.nspname = 'app_data' AND c.relname = 'schoolpoint_migration_provenance'
              AND c.relacl IS NOT NULL
              AND c.relacl @> ARRAY['migration_user=arwdDxt/current_user']::aclitem[]
        ) IS FALSE THEN
            RAISE EXCEPTION 'Неверные права доступа к schoolpoint_migration_provenance. Требуется GRANT INSERT для migration_user.';
        END IF;
    END IF;

    -- Проверить существование роли migration_user
    SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'migration_user') INTO v_migration_user_exists;
    IF NOT v_migration_user_exists THEN
        RAISE EXCEPTION 'Роль migration_user не существует. Создайте роль перед миграцией V9001.';
    END IF;

    -- Установить права (идемпотентно)
    REVOKE ALL ON app_data.schoolpoint_migration_provenance FROM PUBLIC;
    GRANT INSERT ON app_data.schoolpoint_migration_provenance TO migration_user;
END
$$;

-- ============================================================
-- 2. Установка атрибута NOT NULL для столбцов
-- ============================================================

ALTER TABLE app_data.invitations
    ALTER COLUMN token_hash SET NOT NULL,
    ALTER COLUMN hash_key_id SET NOT NULL;

-- ============================================================
-- 3. Добавление CHECK-ограничения на формат хэша
-- ============================================================

ALTER TABLE app_data.invitations
    ADD CONSTRAINT chk_invitations_token_hash_format 
        CHECK (token_hash ~ '^[a-f0-9]{64}$');

-- ============================================================
-- 4. Создание уникального индекса
-- ============================================================

CREATE UNIQUE INDEX uk_invitations_token_hash 
ON app_data.invitations (token_hash);

-- ============================================================
-- 5. ОБЯЗАТЕЛЬНАЯ запись provenance (в этой же транзакции)
-- ============================================================

-- 5.1 CHECK constraint provenance
DO $$
DECLARE
    v_con_oid OID;
    v_con_owner OID;
    v_row_count BIGINT;
BEGIN
    SELECT con.oid, rel.relowner INTO v_con_oid, v_con_owner
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE con.conrelid = 'app_data.invitations'::regclass
      AND con.conname = 'chk_invitations_token_hash_format'
      AND con.contype = 'c';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'CHECK constraint chk_invitations_token_hash_format не найден после CREATE. Provenance не записан.';
    END IF;

    INSERT INTO app_data.schoolpoint_migration_provenance (
        object_kind, object_schema, object_name, object_oid, object_owner, attrelid, attnum, migration_id, comment_marker
    ) VALUES (
        'CONSTRAINT', 'app_data', 'chk_invitations_token_hash_format', 
        v_con_oid, v_con_owner, NULL, NULL, '9001', 'schoolpoint:V9001:chk_invitations_token_hash_format'
    );

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'Provenance для CHECK constraint не записан (ROW_COUNT = %).', v_row_count;
    END IF;
END
$$;

COMMENT ON CONSTRAINT chk_invitations_token_hash_format ON app_data.invitations 
IS 'schoolpoint:V9001:chk_invitations_token_hash_format';

-- 5.2 INDEX provenance
DO $$
DECLARE
    v_idx_oid OID;
    v_idx_owner OID;
    v_idx_relid OID;
    v_row_count BIGINT;
BEGIN
    SELECT c.oid, c.relowner, i.indrelid INTO v_idx_oid, v_idx_owner, v_idx_relid
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    JOIN pg_index i ON i.indexrelid = c.oid
    WHERE n.nspname = 'app_data'
      AND c.relname = 'uk_invitations_token_hash';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Индекс uk_invitations_token_hash не найден после CREATE. Provenance не записан.';
    END IF;

    INSERT INTO app_data.schoolpoint_migration_provenance (
        object_kind, object_schema, object_name, object_oid, object_owner, attrelid, attnum, migration_id, comment_marker
    ) VALUES (
        'INDEX', 'app_data', 'uk_invitations_token_hash', 
        v_idx_oid, v_idx_owner, v_idx_relid, NULL, '9001', 'schoolpoint:V9001:uk_invitations_token_hash'
    );

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'Provenance для INDEX не записан (ROW_COUNT = %).', v_row_count;
    END IF;
END
$$;

COMMENT ON INDEX app_data.uk_invitations_token_hash 
IS 'schoolpoint:V9001:uk_invitations_token_hash';

-- 5.3 NOT NULL token_hash provenance
DO $$
DECLARE
    v_tbl_oid OID;
    v_tbl_owner OID;
    v_attnum INT;
    v_row_count BIGINT;
BEGIN
    SELECT c.oid, c.relowner INTO v_tbl_oid, v_tbl_owner
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Таблица invitations не найдена. Provenance для NOT NULL token_hash не записан.';
    END IF;

    SELECT attnum INTO v_attnum
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass
      AND attname = 'token_hash'
      AND NOT attisdropped
      AND attnum > 0;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Колонка token_hash не найдена в pg_attribute. Provenance для NOT NULL не записан.';
    END IF;

    INSERT INTO app_data.schoolpoint_migration_provenance (
        object_kind, object_schema, object_name, object_oid, object_owner, attrelid, attnum, migration_id, comment_marker
    ) VALUES (
        'COLUMN_NOT_NULL', 'app_data', 'invitations.token_hash', 
        v_tbl_oid, v_tbl_owner, v_tbl_oid, v_attnum, '9001', 'schoolpoint:V9001:invitations.token_hash:NOT_NULL'
    );

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'Provenance для NOT NULL token_hash не записан (ROW_COUNT = %).', v_row_count;
    END IF;
END
$$;

-- 5.4 NOT NULL hash_key_id provenance
DO $$
DECLARE
    v_tbl_oid OID;
    v_tbl_owner OID;
    v_attnum INT;
    v_row_count BIGINT;
BEGIN
    SELECT c.oid, c.relowner INTO v_tbl_oid, v_tbl_owner
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Таблица invitations не найдена. Provenance для NOT NULL hash_key_id не записан.';
    END IF;

    SELECT attnum INTO v_attnum
    FROM pg_attribute
    WHERE attrelid = 'app_data.invitations'::regclass
      AND attname = 'hash_key_id'
      AND NOT attisdropped
      AND attnum > 0;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Колонка hash_key_id не найдена в pg_attribute. Provenance для NOT NULL не записан.';
    END IF;

    INSERT INTO app_data.schoolpoint_migration_provenance (
        object_kind, object_schema, object_name, object_oid, object_owner, attrelid, attnum, migration_id, comment_marker
    ) VALUES (
        'COLUMN_NOT_NULL', 'app_data', 'invitations.hash_key_id', 
        v_tbl_oid, v_tbl_owner, v_tbl_oid, v_attnum, '9001', 'schoolpoint:V9001:invitations.hash_key_id:NOT_NULL'
    );

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 THEN
        RAISE EXCEPTION 'Provenance для NOT NULL hash_key_id не записан (ROW_COUNT = %).', v_row_count;
    END IF;
END
$$;

-- Комментарий-маркеры (дополнительная проверка, не основание для DROP)
COMMENT ON CONSTRAINT chk_invitations_token_hash_format ON app_data.invitations 
IS 'schoolpoint:V9001:chk_invitations_token_hash_format';

COMMENT ON INDEX app_data.uk_invitations_token_hash 
IS 'schoolpoint:V9001:uk_invitations_token_hash';