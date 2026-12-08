-- save_privileges_v9001.sql
-- Транзакционный снимок явных ACL app_data.invitations для V9001.
--
-- ВАЖНО (контракт блокировки Save/Restore):
-- Save и Restore обязаны использовать ОДИН И ТОТ ЖЕ transaction-scoped advisory lock.
-- Обязательное точное выражение для обеих сторон:
--     SELECT pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore'));
-- Restore должен быть исправлен отдельным шагом на это же выражение. Блокировка
-- удерживается до COMMIT/ROLLBACK и снимается автоматически.
--
-- ПОРЯДОК ОПЕРАЦИЙ (Write Freeze / Save / Restore):
-- 1. ВНЕШНЯЯ ПРОЦЕДУРНАЯ ОСТАНОВКА (Write Freeze): ДО запуска скрипта DBA должен
--    остановить все инстансы приложения, пишущие в app_data.invitations.
--    Это процедурный шаг; SQL не может его гарантировать.
-- 2. Эвристическая проверка (после остановки, перед скриптом): pg_stat_activity,
--    pg_locks — подтвердить отсутствие активных пишущих соединений.
-- 3. Запуск save_privileges_v9001.sql:
--    а) Advisory lock (сериализация параллельных запусков).
--    б) Read-only валидация: версия PostgreSQL, идентичность целевой таблицы.
--    в) LOCK TABLE ... IN ACCESS SHARE MODE — защита от DROP/ALTER во время захвата.
--       НЕ блокирует DML; полная изоляция от записи обеспечивается п.1-2.
-- 4. Захват ACL (staging, валидация, atomic swap, COMMIT).
-- 5. После COMMIT — опциональный клиентский CSV-экспорт.
-- 6. Restore (после post-flight): advisory lock, ACCESS EXCLUSIVE, REVOKE/GRANT,
--    верификация, COMMIT.
--
-- Границы протокола:
--   * aclexplode() возвращает только явные ACL-записи; неявные права владельца
--     объекта не являются ACL-записями и не сохраняются как snapshot;
--   * эффективные права (has_table_privilege) и явный состав ACL проверяются
--     раздельно; has_table_privilege не доказывает отсутствие лишних ACL-записей;
--   * существуют только явные табличные и колоночные ACL, MAINTAIN допустим
--     только на уровне таблицы и только на PostgreSQL 17+.

\set ON_ERROR_STOP on

BEGIN;

-- 0. Общая блокировка протокола V9001.
-- CONTRACT: Restore MUST use exactly the same key:
-- pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore')).
SELECT pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore'));

-- ============================================================
-- 0.1. Проверка версии PostgreSQL 14-18
-- ============================================================
DO $$
DECLARE
    v_server_version INT;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;

    IF v_server_version < 140000 OR v_server_version >= 190000 THEN
        RAISE EXCEPTION
            'NO-GO: Unsupported PostgreSQL version %. Supported: 14-18 (server_version_num 140000-189999).',
            v_server_version;
    END IF;
END
$$;

-- ============================================================
-- 0.2. Проверка и фиксация идентичности целевой таблицы до lock
-- ============================================================
DO $$
DECLARE
    v_exists REGCLASS;
    v_table_oid OID;
    v_table_owner OID;
    v_relkind "char";
BEGIN
    SELECT to_regclass('app_data.invitations') INTO v_exists;

    IF v_exists IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Target table app_data.invitations does not exist.';
    END IF;

    SELECT c.oid, c.relowner, c.relkind
    INTO v_table_oid, v_table_owner, v_relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.oid = v_exists;

    IF v_table_oid IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Target table app_data.invitations disappeared during identity check.';
    END IF;

    IF v_relkind <> 'r' THEN
        RAISE EXCEPTION
            'NO-GO: app_data.invitations is not an ordinary table (relkind=%).',
            v_relkind;
    END IF;

    IF v_table_owner IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Table app_data.invitations has no owner.';
    END IF;

    CREATE TEMP TABLE tmp_v9001_identity (
        table_oid OID NOT NULL,
        table_owner OID NOT NULL
    ) ON COMMIT DROP;

    INSERT INTO tmp_v9001_identity (table_oid, table_owner)
    VALUES (v_table_oid, v_table_owner);
END
$$;

-- ACCESS SHARE защищает OID/владельца от DROP/ALTER во время чтения ACL.
-- DML эта блокировка не останавливает; внешний write freeze остаётся процедурным.
LOCK TABLE app_data.invitations IN ACCESS SHARE MODE;

DO $$
DECLARE
    v_table_oid OID;
    v_table_owner OID;
BEGIN
    SELECT c.oid, c.relowner
    INTO v_table_oid, v_table_owner
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF v_table_oid IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Target table app_data.invitations disappeared after lock.';
    END IF;

    IF v_table_oid <> (SELECT table_oid FROM tmp_v9001_identity)
       OR v_table_owner <> (SELECT table_owner FROM tmp_v9001_identity) THEN
        RAISE EXCEPTION
            'NO-GO: Target identity changed between check and lock (OID: %->%, owner: %->%).',
            (SELECT table_oid FROM tmp_v9001_identity), v_table_oid,
            (SELECT table_owner FROM tmp_v9001_identity), v_table_owner;
    END IF;
END
$$;

-- ============================================================
-- 1. Создание backup/meta-таблиц только при их отсутствии.
--    Существующие таблицы не пересоздаются; их схема проверяется в 4.2.
-- ============================================================
DO $$
DECLARE
    v_exists REGCLASS;
BEGIN
    SELECT to_regclass('app_data.v9001_table_privileges_backup') INTO v_exists;
    IF v_exists IS NULL THEN
        CREATE TABLE app_data.v9001_table_privileges_backup (
            grantee OID NOT NULL,
            grantee_name TEXT NOT NULL,
            privilege_type TEXT NOT NULL,
            grantor OID NOT NULL,
            is_grantable BOOLEAN NOT NULL,
            CONSTRAINT v9001_table_privileges_backup_pkey
                PRIMARY KEY (grantee, privilege_type, grantor)
        );
    END IF;

    SELECT to_regclass('app_data.v9001_column_privileges_backup') INTO v_exists;
    IF v_exists IS NULL THEN
        CREATE TABLE app_data.v9001_column_privileges_backup (
            grantee OID NOT NULL,
            grantee_name TEXT NOT NULL,
            table_name TEXT NOT NULL,
            column_name TEXT NOT NULL,
            privilege_type TEXT NOT NULL,
            grantor OID NOT NULL,
            is_grantable BOOLEAN NOT NULL,
            CONSTRAINT v9001_column_privileges_backup_pkey
                PRIMARY KEY (grantee, table_name, column_name, privilege_type, grantor)
        );
    END IF;

    SELECT to_regclass('app_data.v9001_privilege_snapshot_meta') INTO v_exists;
    IF v_exists IS NULL THEN
        CREATE TABLE app_data.v9001_privilege_snapshot_meta (
            snapshot_id UUID NOT NULL DEFAULT gen_random_uuid(),
            migration_version TEXT NOT NULL,
            captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            status TEXT NOT NULL,
            server_version_num INTEGER NOT NULL,
            maintain_supported BOOLEAN NOT NULL,
            CONSTRAINT v9001_privilege_snapshot_meta_pkey
                PRIMARY KEY (snapshot_id),
            CONSTRAINT v9001_privilege_snapshot_meta_migration_version_key
                UNIQUE (migration_version),
            CONSTRAINT v9001_privilege_snapshot_meta_status_check
                CHECK (status IN ('VALID', 'CONSUMED'))
        );
    END IF;
END
$$;

-- ============================================================
-- 2. Захват явных table-level и column-level ACL в staging.
--    Роли разрешаются через pg_roles; PUBLIC имеет grantee = 0.
-- ============================================================
CREATE TEMP TABLE tmp_v9001_table_privs (
    grantee OID NOT NULL,
    grantee_name TEXT NOT NULL,
    privilege_type TEXT NOT NULL,
    grantor OID NOT NULL,
    is_grantable BOOLEAN NOT NULL,
    PRIMARY KEY (grantee, privilege_type, grantor)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_table_privs (
    grantee,
    grantee_name,
    privilege_type,
    grantor,
    is_grantable
)
SELECT
    a.grantee,
    CASE
        WHEN a.grantee = 0 THEN 'PUBLIC'
        ELSE a.grantee::regrole::text
    END,
    a.privilege_type,
    a.grantor,
    a.is_grantable
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(c.relacl) a
WHERE n.nspname = 'app_data'
  AND c.relname = 'invitations';

CREATE TEMP TABLE tmp_v9001_column_privs (
    grantee OID NOT NULL,
    grantee_name TEXT NOT NULL,
    table_name TEXT NOT NULL,
    column_name TEXT NOT NULL,
    privilege_type TEXT NOT NULL,
    grantor OID NOT NULL,
    is_grantable BOOLEAN NOT NULL,
    PRIMARY KEY (grantee, table_name, column_name, privilege_type, grantor)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_column_privs (
    grantee,
    grantee_name,
    table_name,
    column_name,
    privilege_type,
    grantor,
    is_grantable
)
SELECT
    a.grantee,
    CASE
        WHEN a.grantee = 0 THEN 'PUBLIC'
        ELSE a.grantee::regrole::text
    END,
    c.relname::text,
    att.attname::text,
    a.privilege_type,
    a.grantor,
    a.is_grantable
FROM pg_attribute att
JOIN pg_class c ON c.oid = att.attrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(att.attacl) a
WHERE n.nspname = 'app_data'
  AND c.relname = 'invitations'
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND att.attacl IS NOT NULL;

-- ============================================================
-- 3. Проверка staging counts и точного соответствия каталогам.
--    Все JOIN/CROSS JOIN LATERAL находятся в FROM до WHERE.
-- ============================================================
DO $$
DECLARE
    v_catalog_table_count BIGINT;
    v_staging_table_count BIGINT;
    v_catalog_column_count BIGINT;
    v_staging_column_count BIGINT;
    v_table_missing BIGINT;
    v_table_extra BIGINT;
    v_column_missing BIGINT;
    v_column_extra BIGINT;
BEGIN
    SELECT count(*) INTO v_catalog_table_count
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE n.nspname = 'app_data'
      AND c.relname = 'invitations';

    SELECT count(*) INTO v_staging_table_count
    FROM tmp_v9001_table_privs;

    SELECT count(*) INTO v_catalog_column_count
    FROM pg_attribute att
    JOIN pg_class c ON c.oid = att.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(att.attacl) a
    WHERE n.nspname = 'app_data'
      AND c.relname = 'invitations'
      AND att.attnum > 0
      AND NOT att.attisdropped
      AND att.attacl IS NOT NULL;

    SELECT count(*) INTO v_staging_column_count
    FROM tmp_v9001_column_privs;

    -- Записи, присутствующие в каталоге, но отсутствующие в staging.
    SELECT count(*) INTO v_table_missing
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(c.relacl) a
    LEFT JOIN tmp_v9001_table_privs s
      ON s.grantee = a.grantee
     AND s.privilege_type = a.privilege_type
     AND s.grantor = a.grantor
     AND s.is_grantable = a.is_grantable
    WHERE n.nspname = 'app_data'
      AND c.relname = 'invitations'
      AND s.grantee IS NULL;

    -- Записи, присутствующие в staging, но отсутствующие в каталоге.
    SELECT count(*) INTO v_table_extra
    FROM tmp_v9001_table_privs s
    LEFT JOIN (
        SELECT
            a.grantee,
            a.privilege_type,
            a.grantor,
            a.is_grantable
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL aclexplode(c.relacl) a
        WHERE n.nspname = 'app_data'
          AND c.relname = 'invitations'
    ) a
      ON a.grantee = s.grantee
     AND a.privilege_type = s.privilege_type
     AND a.grantor = s.grantor
     AND a.is_grantable = s.is_grantable
    WHERE a.grantee IS NULL;

    -- Колоночные записи, присутствующие в каталоге, но отсутствующие в staging.
    SELECT count(*) INTO v_column_missing
    FROM pg_attribute att
    JOIN pg_class c ON c.oid = att.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(att.attacl) a
    LEFT JOIN tmp_v9001_column_privs s
      ON s.grantee = a.grantee
     AND s.table_name = c.relname::text
     AND s.column_name = att.attname::text
     AND s.privilege_type = a.privilege_type
     AND s.grantor = a.grantor
     AND s.is_grantable = a.is_grantable
    WHERE n.nspname = 'app_data'
      AND c.relname = 'invitations'
      AND att.attnum > 0
      AND NOT att.attisdropped
      AND att.attacl IS NOT NULL
      AND s.grantee IS NULL;

    -- Колоночные записи, присутствующие в staging, но отсутствующие в каталоге.
    SELECT count(*) INTO v_column_extra
    FROM tmp_v9001_column_privs s
    LEFT JOIN (
        SELECT
            a.grantee,
            c.relname::text AS table_name,
            att.attname::text AS column_name,
            a.privilege_type,
            a.grantor,
            a.is_grantable
        FROM pg_attribute att
        JOIN pg_class c ON c.oid = att.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        WHERE n.nspname = 'app_data'
          AND c.relname = 'invitations'
          AND att.attnum > 0
          AND NOT att.attisdropped
          AND att.attacl IS NOT NULL
    ) a
      ON a.grantee = s.grantee
     AND a.table_name = s.table_name
     AND a.column_name = s.column_name
     AND a.privilege_type = s.privilege_type
     AND a.grantor = s.grantor
     AND a.is_grantable = s.is_grantable
    WHERE a.grantee IS NULL;

    IF v_catalog_table_count <> v_staging_table_count
       OR v_catalog_column_count <> v_staging_column_count
       OR v_table_missing <> 0
       OR v_table_extra <> 0
       OR v_column_missing <> 0
       OR v_column_extra <> 0 THEN
        RAISE EXCEPTION
            'NO-GO: Staging ACL mismatch. Table catalog/staging=%(%), missing=%, extra=%; Column catalog/staging=%(%), missing=%, extra=%.',
            v_catalog_table_count,
            v_staging_table_count,
            v_table_missing,
            v_table_extra,
            v_catalog_column_count,
            v_staging_column_count,
            v_column_missing,
            v_column_extra;
    END IF;
END
$$;

-- ============================================================
-- 4. Валидация данных staging
-- ============================================================
-- 4.1. Допустимые privilege types и корректность grantee.
DO $$
DECLARE
    v_server_version INT;
    v_maintain_supported BOOLEAN;
    v_bad_table_privileges TEXT;
    v_bad_column_privileges TEXT;
    v_bad_grantees TEXT;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;
    v_maintain_supported := (v_server_version >= 170000);

    SELECT string_agg(DISTINCT s.privilege_type, ', ' ORDER BY s.privilege_type)
    INTO v_bad_table_privileges
    FROM tmp_v9001_table_privs s
    WHERE NOT (
        s.privilege_type IN (
            'SELECT', 'INSERT', 'UPDATE', 'DELETE',
            'TRUNCATE', 'REFERENCES', 'TRIGGER'
        )
        OR (s.privilege_type = 'MAINTAIN' AND v_maintain_supported)
    );

    IF v_bad_table_privileges IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unsupported table privilege type(s) in staging: %. MAINTAIN is allowed only on PostgreSQL 17+.',
            v_bad_table_privileges;
    END IF;

    SELECT string_agg(DISTINCT s.privilege_type, ', ' ORDER BY s.privilege_type)
    INTO v_bad_column_privileges
    FROM tmp_v9001_column_privs s
    WHERE s.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES');

    IF v_bad_column_privileges IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unsupported column privilege type(s) in staging: %.',
            v_bad_column_privileges;
    END IF;

    SELECT string_agg(DISTINCT s.grantee_name, ', ' ORDER BY s.grantee_name)
    INTO v_bad_grantees
    FROM (
        SELECT grantee, grantee_name FROM tmp_v9001_table_privs
        UNION
        SELECT grantee, grantee_name FROM tmp_v9001_column_privs
    ) s
    LEFT JOIN pg_roles r ON r.oid = s.grantee
    WHERE (s.grantee = 0 AND s.grantee_name <> 'PUBLIC')
       OR (s.grantee <> 0 AND (r.oid IS NULL OR r.rolname <> s.grantee_name));

    IF v_bad_grantees IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unresolvable or inconsistently named ACL grantee(s): %.',
            v_bad_grantees;
    END IF;
END
$$;

-- 4.2. Полная проверка схемы backup/meta-таблиц.
--      v_exists имеет тип regclass; отсутствие объекта проверяется только через IS NULL.
--      Владелец проверяется по OID через pg_class.relowner.
CREATE TEMP TABLE tmp_v9001_expected_schema (
    table_name NAME NOT NULL,
    column_name NAME NOT NULL,
    expected_type_oid OID NOT NULL,
    expected_type_typmod INTEGER NOT NULL,
    expected_not_null BOOLEAN NOT NULL,
    PRIMARY KEY (table_name, column_name)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_expected_schema (
    table_name,
    column_name,
    expected_type_oid,
    expected_type_typmod,
    expected_not_null
) VALUES
    ('v9001_table_privileges_backup', 'grantee', 'oid'::regtype, -1, true),
    ('v9001_table_privileges_backup', 'grantee_name', 'text'::regtype, -1, true),
    ('v9001_table_privileges_backup', 'privilege_type', 'text'::regtype, -1, true),
    ('v9001_table_privileges_backup', 'grantor', 'oid'::regtype, -1, true),
    ('v9001_table_privileges_backup', 'is_grantable', 'boolean'::regtype, -1, true),

    ('v9001_column_privileges_backup', 'grantee', 'oid'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'grantee_name', 'text'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'table_name', 'text'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'column_name', 'text'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'privilege_type', 'text'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'grantor', 'oid'::regtype, -1, true),
    ('v9001_column_privileges_backup', 'is_grantable', 'boolean'::regtype, -1, true),

    ('v9001_privilege_snapshot_meta', 'snapshot_id', 'uuid'::regtype, -1, true),
    ('v9001_privilege_snapshot_meta', 'migration_version', 'text'::regtype, -1, true),
    ('v9001_privilege_snapshot_meta', 'captured_at', 'timestamp with time zone'::regtype, -1, true),
    ('v9001_privilege_snapshot_meta', 'status', 'text'::regtype, -1, true),
    ('v9001_privilege_snapshot_meta', 'server_version_num', 'integer'::regtype, -1, true),
    ('v9001_privilege_snapshot_meta', 'maintain_supported', 'boolean'::regtype, -1, true);

CREATE TEMP TABLE tmp_v9001_expected_pk (
    table_name NAME NOT NULL,
    pk_order INTEGER NOT NULL,
    column_name NAME NOT NULL,
    PRIMARY KEY (table_name, pk_order),
    UNIQUE (table_name, column_name)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_expected_pk (table_name, pk_order, column_name) VALUES
    ('v9001_table_privileges_backup', 1, 'grantee'),
    ('v9001_table_privileges_backup', 2, 'privilege_type'),
    ('v9001_table_privileges_backup', 3, 'grantor'),

    ('v9001_column_privileges_backup', 1, 'grantee'),
    ('v9001_column_privileges_backup', 2, 'table_name'),
    ('v9001_column_privileges_backup', 3, 'column_name'),
    ('v9001_column_privileges_backup', 4, 'privilege_type'),
    ('v9001_column_privileges_backup', 5, 'grantor'),

    ('v9001_privilege_snapshot_meta', 1, 'snapshot_id');

DO $$
DECLARE
    v_table_name NAME;
    v_exists REGCLASS;
    v_owner OID;
    v_current_user_oid OID;
    v_relkind "char";
    v_expected_column_count BIGINT;
    v_actual_column_count BIGINT;
    v_missing_columns TEXT;
    v_extra_columns TEXT;
    v_type_mismatches TEXT;
    v_not_null_mismatches TEXT;
    v_pk_count BIGINT;
    v_actual_pk_columns TEXT[];
    v_expected_pk_columns TEXT[];
    v_meta_unique_count BIGINT;
    v_meta_check_count BIGINT;
    v_migration_version_attnum SMALLINT;
    v_status_attnum SMALLINT;
    v_actual_unique_columns TEXT[];
    v_actual_check_columns TEXT[];
    v_status_check_definition TEXT;
    v_status_check_normalized TEXT;
BEGIN
    SELECT r.oid INTO v_current_user_oid
    FROM pg_roles r
    WHERE r.rolname = current_user;

    IF v_current_user_oid IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Cannot resolve current_user OID for owner checks.';
    END IF;

    FOR v_table_name IN
        SELECT DISTINCT e.table_name
        FROM tmp_v9001_expected_schema e
        ORDER BY e.table_name
    LOOP
        SELECT to_regclass(format('app_data.%I', v_table_name)) INTO v_exists;

        IF v_exists IS NULL THEN
            RAISE EXCEPTION
                'NO-GO: Required backup/meta table app_data.% does not exist.',
                v_table_name;
        END IF;

        SELECT c.relowner, c.relkind
        INTO v_owner, v_relkind
        FROM pg_class c
        WHERE c.oid = v_exists;

        IF v_owner IS NULL THEN
            RAISE EXCEPTION
                'NO-GO: Cannot resolve owner OID for app_data.%.',
                v_table_name;
        END IF;

        IF v_owner <> v_current_user_oid THEN
            RAISE EXCEPTION
                'NO-GO: Unexpected owner of app_data.% (owner OID %, current_user OID %).',
                v_table_name, v_owner, v_current_user_oid;
        END IF;

        IF v_relkind <> 'r' THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% is not an ordinary table (relkind=%).',
                v_table_name, v_relkind;
        END IF;

        SELECT count(*) INTO v_expected_column_count
        FROM tmp_v9001_expected_schema e
        WHERE e.table_name = v_table_name;

        SELECT count(*) INTO v_actual_column_count
        FROM pg_attribute att
        WHERE att.attrelid = v_exists
          AND att.attnum > 0
          AND NOT att.attisdropped;

        IF v_actual_column_count <> v_expected_column_count THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% has % columns; expected exactly %.',
                v_table_name, v_actual_column_count, v_expected_column_count;
        END IF;

        SELECT string_agg(e.column_name::text, ', ' ORDER BY e.column_name)
        INTO v_missing_columns
        FROM tmp_v9001_expected_schema e
        LEFT JOIN pg_attribute att
          ON att.attrelid = v_exists
         AND att.attname = e.column_name
         AND att.attnum > 0
         AND NOT att.attisdropped
        WHERE e.table_name = v_table_name
          AND att.attname IS NULL;

        IF v_missing_columns IS NOT NULL THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% is missing expected column(s): %.',
                v_table_name, v_missing_columns;
        END IF;

        SELECT string_agg(att.attname::text, ', ' ORDER BY att.attname)
        INTO v_extra_columns
        FROM pg_attribute att
        LEFT JOIN tmp_v9001_expected_schema e
          ON e.table_name = v_table_name
         AND e.column_name = att.attname
        WHERE att.attrelid = v_exists
          AND att.attnum > 0
          AND NOT att.attisdropped
          AND e.column_name IS NULL;

        IF v_extra_columns IS NOT NULL THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% has unexpected column(s): %.',
                v_table_name, v_extra_columns;
        END IF;

        SELECT string_agg(
                   format(
                       '%s (expected %s typmod %, actual %s typmod %)',
                       att.attname,
                       format_type(e.expected_type_oid, e.expected_type_typmod),
                       e.expected_type_typmod,
                       format_type(att.atttypid, att.atttypmod),
                       att.atttypmod
                   ),
                   ', '
                   ORDER BY att.attname
               )
        INTO v_type_mismatches
        FROM pg_attribute att
        JOIN tmp_v9001_expected_schema e
          ON e.table_name = v_table_name
         AND e.column_name = att.attname
        WHERE att.attrelid = v_exists
          AND att.attnum > 0
          AND NOT att.attisdropped
          AND (att.atttypid <> e.expected_type_oid
               OR att.atttypmod <> e.expected_type_typmod);

        IF v_type_mismatches IS NOT NULL THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% has column type/typmod mismatch(es): %.',
                v_table_name, v_type_mismatches;
        END IF;

        SELECT string_agg(
                   format(
                       '%s (expected NOT NULL=%, actual NOT NULL=%)',
                       att.attname, e.expected_not_null, att.attnotnull
                   ),
                   ', '
                   ORDER BY att.attname
               )
        INTO v_not_null_mismatches
        FROM pg_attribute att
        JOIN tmp_v9001_expected_schema e
          ON e.table_name = v_table_name
         AND e.column_name = att.attname
        WHERE att.attrelid = v_exists
          AND att.attnum > 0
          AND NOT att.attisdropped
          AND att.attnotnull IS DISTINCT FROM e.expected_not_null;

        IF v_not_null_mismatches IS NOT NULL THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% has NOT NULL mismatch(es): %.',
                v_table_name, v_not_null_mismatches;
        END IF;

        SELECT count(*) INTO v_pk_count
        FROM pg_constraint con
        WHERE con.conrelid = v_exists
          AND con.contype = 'p';

        IF v_pk_count <> 1 THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% must have exactly one PRIMARY KEY; found %.',
                v_table_name, v_pk_count;
        END IF;

        -- Точный состав и порядок столбцов PK: conkey разворачивается с
        -- сохранением порядка, поэтому дополнительные ключевые столбцы невозможны.
        SELECT array_agg(att.attname::text ORDER BY key_col.ordinality)
        INTO v_actual_pk_columns
        FROM pg_constraint con
        CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY
            AS key_col(attnum, ordinality)
        JOIN pg_attribute att
          ON att.attrelid = con.conrelid
         AND att.attnum = key_col.attnum
        WHERE con.conrelid = v_exists
          AND con.contype = 'p';

        SELECT array_agg(p.column_name::text ORDER BY p.pk_order)
        INTO v_expected_pk_columns
        FROM tmp_v9001_expected_pk p
        WHERE p.table_name = v_table_name;

        IF v_actual_pk_columns IS DISTINCT FROM v_expected_pk_columns THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% PRIMARY KEY columns/order mismatch. Expected %, actual %.',
                v_table_name, v_expected_pk_columns, v_actual_pk_columns;
        END IF;

        -- 4.2.1. Для metadata-таблицы проверяем точный набор ожидаемых
        -- UNIQUE/CHECK ограничений и их привязку к столбцам.
        IF v_table_name = 'v9001_privilege_snapshot_meta' THEN
            SELECT att.attnum INTO v_migration_version_attnum
            FROM pg_attribute att
            WHERE att.attrelid = v_exists
              AND att.attname = 'migration_version'
              AND att.attnum > 0
              AND NOT att.attisdropped;

            SELECT att.attnum INTO v_status_attnum
            FROM pg_attribute att
            WHERE att.attrelid = v_exists
              AND att.attname = 'status'
              AND att.attnum > 0
              AND NOT att.attisdropped;

            IF v_migration_version_attnum IS NULL OR v_status_attnum IS NULL THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% is missing migration_version/status column required for constraint checks.',
                    v_table_name;
            END IF;

            -- Ожидается ровно один UNIQUE constraint; он должен быть
            -- validated и NOT DEFERRABLE, чтобы быть допустимым арбитром
            -- для ON CONFLICT. Его точный состав проверяется ниже как
            -- ровно (migration_version).
            SELECT count(*) INTO v_meta_unique_count
            FROM pg_constraint con
            WHERE con.conrelid = v_exists
              AND con.contype = 'u';

            IF v_meta_unique_count <> 1 THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% must have exactly one UNIQUE constraint; found %.',
                    v_table_name, v_meta_unique_count;
            END IF;

            SELECT array_agg(att.attname::text ORDER BY key_col.ordinality)
            INTO v_actual_unique_columns
            FROM pg_constraint con
            CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY
                AS key_col(attnum, ordinality)
            JOIN pg_attribute att
              ON att.attrelid = con.conrelid
             AND att.attnum = key_col.attnum
            WHERE con.conrelid = v_exists
              AND con.contype = 'u'
              AND con.convalidated
              AND con.condeferrable = false
            GROUP BY con.oid;

            IF v_actual_unique_columns IS DISTINCT FROM
               ARRAY['migration_version']::text[] THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% UNIQUE constraint columns mismatch. Expected %, actual %.',
                    v_table_name,
                    ARRAY['migration_version']::text[],
                    v_actual_unique_columns;
            END IF;

            -- Ожидается ровно один CHECK constraint на status; он должен
            -- быть validated.
            SELECT count(*) INTO v_meta_check_count
            FROM pg_constraint con
            WHERE con.conrelid = v_exists
              AND con.contype = 'c';

            IF v_meta_check_count <> 1 THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% must have exactly one CHECK constraint; found %.',
                    v_table_name, v_meta_check_count;
            END IF;

            SELECT array_agg(att.attname::text ORDER BY key_col.ordinality)
            INTO v_actual_check_columns
            FROM pg_constraint con
            CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY
                AS key_col(attnum, ordinality)
            JOIN pg_attribute att
              ON att.attrelid = con.conrelid
             AND att.attnum = key_col.attnum
            WHERE con.conrelid = v_exists
              AND con.contype = 'c'
              AND con.convalidated
            GROUP BY con.oid;

            IF v_actual_check_columns IS DISTINCT FROM
               ARRAY['status']::text[] THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% CHECK constraint must reference exactly (status); actual %.',
                    v_table_name, v_actual_check_columns;
            END IF;

            -- pg_get_constraintdef() проверяется после нормализации:
            -- удаляются type casts, пробелы, скобки, запятые и квадратные
            -- скобки. Допускаются эквивалентные формы OR / IN / = ANY
            -- для двух значений.
            SELECT pg_get_constraintdef(con.oid, true)
            INTO v_status_check_definition
            FROM pg_constraint con
            WHERE con.conrelid = v_exists
              AND con.contype = 'c'
              AND con.convalidated;

            v_status_check_normalized := regexp_replace(
                regexp_replace(
                    regexp_replace(
                        v_status_check_definition,
                        '::[a-zA-Z_ ]+',
                        '',
                        'g'
                    ),
                    '[[:space:]]+',
                    '',
                    'g'
                ),
                '[][(),]',
                '',
                'g'
            );

            IF v_status_check_normalized NOT IN (
                $chk$CHECKstatus='VALID'ORstatus='CONSUMED'$chk$,
                $chk$CHECKstatus='CONSUMED'ORstatus='VALID'$chk$,
                $chk$CHECKstatus=ANYARRAY'VALID''CONSUMED'$chk$,
                $chk$CHECKstatus=ANYARRAY'CONSUMED''VALID'$chk$,
                $chk$CHECKstatusIN'VALID''CONSUMED'$chk$,
                $chk$CHECKstatusIN'CONSUMED''VALID'$chk$
            ) THEN
                RAISE EXCEPTION
                    'NO-GO: app_data.% CHECK constraint on status must allow values exactly {VALID, CONSUMED}; actual definition: %',
                    v_table_name, v_status_check_definition;
            END IF;
        END IF;
    END LOOP;
END
$$;

-- 4.3. Нормализация ACL backup/meta-таблиц.
--      Политика доступа сохраняется: PUBLIC не получает доступа, migration_user
--      получает права, необходимые Save/Restore. GRANT другим ролям не отзываются.
DO $$
DECLARE
    v_migration_user_oid OID;
BEGIN
    SELECT r.oid INTO v_migration_user_oid
    FROM pg_roles r
    WHERE r.rolname = 'migration_user';

    IF v_migration_user_oid IS NULL THEN
        RAISE EXCEPTION
            'NO-GO: Role migration_user does not exist; cannot configure backup/meta ACL policy.';
    END IF;
END
$$;


-- Права backup/meta-таблиц, предусмотренные протоколом Save/Restore:
-- PUBLIC не получает доступа; migration_user получает права, необходимые
-- для чтения снимка и атомарной замены данных при выполнении restore.
-- Существующие GRANT другим ролям здесь не отзываются.
REVOKE ALL PRIVILEGES ON TABLE app_data.v9001_table_privileges_backup FROM PUBLIC;
REVOKE ALL PRIVILEGES ON TABLE app_data.v9001_column_privileges_backup FROM PUBLIC;
REVOKE ALL PRIVILEGES ON TABLE app_data.v9001_privilege_snapshot_meta FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE app_data.v9001_table_privileges_backup
TO migration_user;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE app_data.v9001_column_privileges_backup
TO migration_user;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE app_data.v9001_privilege_snapshot_meta
TO migration_user;

-- 4.4. Проверка после идемпотентной выдачи прав: эффективные права и
--      отдельно явный состав ACL для PUBLIC/migration_user.
DO $$
DECLARE
    v_table_name NAME;
    v_exists REGCLASS;
    v_owner OID;
    v_migration_user_oid OID;
    v_privilege TEXT;
    v_required_privileges TEXT[];
    v_public_acl_count BIGINT;
    v_migration_acl_privileges TEXT[];
    v_other_acl_grantees TEXT;
BEGIN
    SELECT r.oid INTO v_migration_user_oid
    FROM pg_roles r
    WHERE r.rolname = 'migration_user';

    IF v_migration_user_oid IS NULL THEN
        RAISE EXCEPTION
            'NO-GO: Role migration_user disappeared before ACL verification.';
    END IF;

    FOR v_table_name IN
        SELECT DISTINCT e.table_name
        FROM tmp_v9001_expected_schema e
        ORDER BY e.table_name
    LOOP
        SELECT to_regclass(format('app_data.%I', v_table_name)) INTO v_exists;

        IF v_exists IS NULL THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% disappeared after ACL grants.',
                v_table_name;
        END IF;

        SELECT c.relowner INTO v_owner
        FROM pg_class c
        WHERE c.oid = v_exists;

        v_required_privileges := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']::text[];

        FOREACH v_privilege IN ARRAY v_required_privileges
        LOOP
            IF NOT has_table_privilege(
                       current_user,
                       format('app_data.%I', v_table_name),
                       v_privilege
                   ) THEN
                RAISE EXCEPTION
                    'NO-GO: current_user lacks effective % privilege on app_data.% after grants.',
                    v_privilege, v_table_name;
            END IF;

            IF NOT has_table_privilege(
                       'migration_user',
                       format('app_data.%I', v_table_name),
                       v_privilege
                   ) THEN
                RAISE EXCEPTION
                    'NO-GO: migration_user lacks effective % privilege on app_data.% after grants.',
                    v_privilege, v_table_name;
            END IF;
        END LOOP;

        SELECT count(*) INTO v_public_acl_count
        FROM pg_class c
        CROSS JOIN LATERAL aclexplode(c.relacl) a
        WHERE c.oid = v_exists
          AND a.grantee = 0;

        IF v_public_acl_count <> 0 THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% still has explicit PUBLIC ACL entries after REVOKE.',
                v_table_name;
        END IF;

        IF v_migration_user_oid <> v_owner THEN
            SELECT COALESCE(array_agg(DISTINCT a.privilege_type), ARRAY[]::text[])
            INTO v_migration_acl_privileges
            FROM pg_class c
            CROSS JOIN LATERAL aclexplode(c.relacl) a
            WHERE c.oid = v_exists
              AND a.grantee = v_migration_user_oid;

            IF NOT (v_required_privileges <@ v_migration_acl_privileges) THEN
                RAISE EXCEPTION
                    'NO-GO: migration_user explicit ACL on app_data.% is incomplete after grants. Required %, explicit %.',
                    v_table_name, v_required_privileges, v_migration_acl_privileges;
            END IF;
        END IF;

        -- Явный состав ACL проверяется отдельно от has_table_privilege.
        -- Посторонние GRANT не удаляются и не считаются частью политики скрипта;
        -- они фиксируются в NOTICE для независимого аудита.
        SELECT string_agg(g.grantee_name, ', ' ORDER BY g.grantee_name)
        INTO v_other_acl_grantees
        FROM (
            SELECT DISTINCT
                CASE
                    WHEN a.grantee = 0 THEN 'PUBLIC'
                    ELSE a.grantee::regrole::text
                END AS grantee_name
            FROM pg_class c
            CROSS JOIN LATERAL aclexplode(c.relacl) a
            WHERE c.oid = v_exists
              AND a.grantee NOT IN (0, v_owner, v_migration_user_oid)
        ) g;

        IF v_other_acl_grantees IS NOT NULL THEN
            RAISE NOTICE
                'V9001 SAVE: external explicit ACL grantee(s) on app_data.% left untouched: %.',
                v_table_name, v_other_acl_grantees;
        END IF;
    END LOOP;
END
$$;

-- ============================================================
-- 5. Защита существующего VALID snapshot от перезаписи
--    (выполняется после advisory lock и проверки схемы).
-- ============================================================
DO $$
DECLARE
    v_valid_snapshot_count BIGINT;
BEGIN
    SELECT count(*) INTO v_valid_snapshot_count
    FROM app_data.v9001_privilege_snapshot_meta
    WHERE migration_version = '9001'
      AND status = 'VALID';

    IF v_valid_snapshot_count <> 0 THEN
        RAISE EXCEPTION
            'NO-GO: A VALID V9001 snapshot already exists (count %). Explicit DBA action is required before overwrite.',
            v_valid_snapshot_count;
    END IF;
END
$$;

-- ============================================================
-- 6. Атомарная замена backup-данных и upsert metadata
-- ============================================================
DO $$
DECLARE
    v_staging_table_count BIGINT;
    v_staging_column_count BIGINT;
    v_inserted_count BIGINT;
    v_server_version INT;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;

    SELECT count(*) INTO v_staging_table_count FROM tmp_v9001_table_privs;
    SELECT count(*) INTO v_staging_column_count FROM tmp_v9001_column_privs;

    DELETE FROM app_data.v9001_table_privileges_backup;
    INSERT INTO app_data.v9001_table_privileges_backup (
        grantee,
        grantee_name,
        privilege_type,
        grantor,
        is_grantable
    )
    SELECT
        s.grantee,
        s.grantee_name,
        s.privilege_type,
        s.grantor,
        s.is_grantable
    FROM tmp_v9001_table_privs s
    ORDER BY s.grantee, s.privilege_type, s.grantor;

    GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
    IF v_inserted_count <> v_staging_table_count THEN
        RAISE EXCEPTION
            'NO-GO: Table backup row count mismatch after atomic swap: inserted %, staging %.',
            v_inserted_count, v_staging_table_count;
    END IF;

    DELETE FROM app_data.v9001_column_privileges_backup;
    INSERT INTO app_data.v9001_column_privileges_backup (
        grantee,
        grantee_name,
        table_name,
        column_name,
        privilege_type,
        grantor,
        is_grantable
    )
    SELECT
        s.grantee,
        s.grantee_name,
        s.table_name,
        s.column_name,
        s.privilege_type,
        s.grantor,
        s.is_grantable
    FROM tmp_v9001_column_privs s
    ORDER BY s.grantee, s.table_name, s.column_name, s.privilege_type, s.grantor;

    GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
    IF v_inserted_count <> v_staging_column_count THEN
        RAISE EXCEPTION
            'NO-GO: Column backup row count mismatch after atomic swap: inserted %, staging %.',
            v_inserted_count, v_staging_column_count;
    END IF;

    INSERT INTO app_data.v9001_privilege_snapshot_meta (
        snapshot_id,
        migration_version,
        captured_at,
        status,
        server_version_num,
        maintain_supported
    ) VALUES (
        gen_random_uuid(),
        '9001',
        now(),
        'VALID',
        v_server_version,
        (v_server_version >= 170000)
    )
    ON CONFLICT (migration_version) DO UPDATE
    SET snapshot_id = EXCLUDED.snapshot_id,
        captured_at = EXCLUDED.captured_at,
        status = EXCLUDED.status,
        server_version_num = EXCLUDED.server_version_num,
        maintain_supported = EXCLUDED.maintain_supported;

    IF (SELECT count(*)
        FROM app_data.v9001_privilege_snapshot_meta
        WHERE migration_version = '9001'
          AND status = 'VALID') <> 1 THEN
        RAISE EXCEPTION
            'NO-GO: Expected exactly one VALID V9001 snapshot row after metadata upsert.';
    END IF;
END
$$;

COMMIT;

-- ============================================================
-- 7. Клиентский экспорт после COMMIT (psql \copy, не серверный COPY).
--    Экспорт не входит в транзакцию захвата снимка.
-- ============================================================
\copy (SELECT grantee, grantee_name, privilege_type, grantor, is_grantable FROM app_data.v9001_table_privileges_backup ORDER BY grantee, privilege_type, grantor) TO '/tmp/v9001_table_privileges.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT grantee, grantee_name, table_name, column_name, privilege_type, grantor, is_grantable FROM app_data.v9001_column_privileges_backup ORDER BY grantee, table_name, column_name, privilege_type, grantor) TO '/tmp/v9001_column_privileges.csv' WITH (FORMAT csv, HEADER true)
