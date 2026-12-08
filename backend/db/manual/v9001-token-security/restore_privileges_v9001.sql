-- restore_privileges_v9001.sql
-- Transactional restoration of effective privileges on app_data.invitations
-- Must be run AFTER post-flight passes, in a single transaction
-- Verifies effective privilege set, reports grantor audit separately

\set ON_ERROR_STOP on

BEGIN;

-- 0. Shared V9001 advisory lock.
-- Must match Save SQL character-for-character.
-- Transaction-scoped: held until COMMIT/ROLLBACK, never session-level.
SELECT pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore'));

-- 0.1. Static validation of snapshot/meta table structures.
--      Runs after the shared lock and before reading snapshot rows or changing ACLs.
CREATE TEMP TABLE tmp_v9001_restore_expected_schema (
    table_name NAME NOT NULL,
    column_name NAME NOT NULL,
    expected_type_oid OID NOT NULL,
    expected_type_typmod INTEGER NOT NULL,
    expected_not_null BOOLEAN NOT NULL,
    PRIMARY KEY (table_name, column_name)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_restore_expected_schema (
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

CREATE TEMP TABLE tmp_v9001_restore_expected_pk (
    table_name NAME NOT NULL,
    pk_order INTEGER NOT NULL,
    column_name NAME NOT NULL,
    PRIMARY KEY (table_name, pk_order),
    UNIQUE (table_name, column_name)
) ON COMMIT DROP;

INSERT INTO tmp_v9001_restore_expected_pk (table_name, pk_order, column_name) VALUES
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
    v_is_superuser BOOLEAN;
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
    v_actual_unique_columns TEXT[];
    v_actual_check_columns TEXT[];
    v_status_check_definition TEXT;
    v_status_check_normalized TEXT;
BEGIN
    SELECT r.oid, r.rolsuper
    INTO v_current_user_oid, v_is_superuser
    FROM pg_roles r
    WHERE r.rolname = current_user;

    IF v_current_user_oid IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Cannot resolve current_user OID.';
    END IF;

    FOR v_table_name IN
        SELECT DISTINCT e.table_name
        FROM tmp_v9001_restore_expected_schema e
        ORDER BY e.table_name
    LOOP
        SELECT to_regclass(format('app_data.%I', v_table_name)) INTO v_exists;

        IF v_exists IS NULL THEN
            RAISE EXCEPTION
                'NO-GO: Required V9001 snapshot table app_data.% does not exist.',
                v_table_name;
        END IF;

        SELECT c.relowner, c.relkind
        INTO v_owner, v_relkind
        FROM pg_class c
        WHERE c.oid = v_exists;

        IF v_owner IS NULL THEN
            RAISE EXCEPTION
                'NO-GO: Cannot resolve owner for app_data.%.',
                v_table_name;
        END IF;

        IF NOT v_is_superuser AND v_owner <> v_current_user_oid THEN
            RAISE EXCEPTION
                'NO-GO: Session lacks ownership of app_data.% required for a safe transactional restore/cleanup. Owner OID %, current_user OID %.',
                v_table_name, v_owner, v_current_user_oid;
        END IF;

        IF v_relkind <> 'r' THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% is not an ordinary table (relkind=%).',
                v_table_name, v_relkind;
        END IF;

        SELECT count(*) INTO v_expected_column_count
        FROM tmp_v9001_restore_expected_schema e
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
        FROM tmp_v9001_restore_expected_schema e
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
        LEFT JOIN tmp_v9001_restore_expected_schema e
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
        JOIN tmp_v9001_restore_expected_schema e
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
        JOIN tmp_v9001_restore_expected_schema e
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
        FROM tmp_v9001_restore_expected_pk p
        WHERE p.table_name = v_table_name;

        IF v_actual_pk_columns IS DISTINCT FROM v_expected_pk_columns THEN
            RAISE EXCEPTION
                'NO-GO: app_data.% PRIMARY KEY columns/order mismatch. Expected %, actual %.',
                v_table_name, v_expected_pk_columns, v_actual_pk_columns;
        END IF;
    END LOOP;

    -- Metadata constraints required by Restore.
    SELECT to_regclass('app_data.v9001_privilege_snapshot_meta') INTO v_exists;

    IF v_exists IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Metadata table app_data.v9001_privilege_snapshot_meta is missing.';
    END IF;

    SELECT count(*) INTO v_meta_unique_count
    FROM pg_constraint con
    WHERE con.conrelid = v_exists
      AND con.contype = 'u';

    IF v_meta_unique_count <> 1 THEN
        RAISE EXCEPTION
            'NO-GO: Metadata must have exactly one UNIQUE constraint; found %.',
            v_meta_unique_count;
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
            'NO-GO: Metadata UNIQUE constraint must be validated, NOT DEFERRABLE, and exactly on (migration_version). Actual %.',
            v_actual_unique_columns;
    END IF;

    SELECT count(*) INTO v_meta_check_count
    FROM pg_constraint con
    WHERE con.conrelid = v_exists
      AND con.contype = 'c';

    IF v_meta_check_count <> 1 THEN
        RAISE EXCEPTION
            'NO-GO: Metadata must have exactly one CHECK constraint; found %.',
            v_meta_check_count;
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
            'NO-GO: Metadata CHECK constraint must be validated and reference exactly (status). Actual %.',
            v_actual_check_columns;
    END IF;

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

    IF v_status_check_normalized IS NULL OR v_status_check_normalized NOT IN (
        $chk$CHECKstatus='VALID'ORstatus='CONSUMED'$chk$,
        $chk$CHECKstatus='CONSUMED'ORstatus='VALID'$chk$,
        $chk$CHECKstatus=ANYARRAY'VALID''CONSUMED'$chk$,
        $chk$CHECKstatus=ANYARRAY'CONSUMED''VALID'$chk$,
        $chk$CHECKstatusIN'VALID''CONSUMED'$chk$,
        $chk$CHECKstatusIN'CONSUMED''VALID'$chk$
    ) THEN
        RAISE EXCEPTION
            'NO-GO: Metadata CHECK constraint must allow status values exactly {VALID, CONSUMED}. Actual definition: %',
            v_status_check_definition;
    END IF;
END
$$;

-- 0.2. Version gate and snapshot compatibility
DO $$
DECLARE
    v_server_version INT;
    v_snapshot_version INT;
    v_maintain_supported BOOLEAN;
    v_snapshot_maintain BOOLEAN;
    v_status TEXT;
    v_snapshot_age INTERVAL;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;
    IF v_server_version < 140000 OR v_server_version >= 190000 THEN
        RAISE EXCEPTION 'NO-GO: Unsupported PostgreSQL version %. Supported: 14-18 (server_version_num 140000-189999).', v_server_version;
    END IF;

    SELECT status, server_version_num, maintain_supported, 
           now() - captured_at
    INTO v_status, v_snapshot_version, v_snapshot_maintain, v_snapshot_age
    FROM app_data.v9001_privilege_snapshot_meta
    WHERE migration_version = '9001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NO-GO: Snapshot metadata for V9001 not found.';
    END IF;

    IF v_status <> 'VALID' THEN
        RAISE EXCEPTION 'NO-GO: Snapshot status is % (expected VALID).', v_status;
    END IF;

    -- Snapshot version must be within supported range
    IF v_snapshot_version IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Snapshot metadata server_version_num is NULL. The snapshot was captured without version metadata; capture a new snapshot.';
    END IF;
    IF v_snapshot_version < 140000 OR v_snapshot_version >= 190000 THEN
        RAISE EXCEPTION 'NO-GO: Snapshot was captured on unsupported PostgreSQL version %. Supported: 14-18 (server_version_num 140000-189999).', v_snapshot_version;
    END IF;

    -- Snapshot version must not exceed current server version
    IF v_snapshot_version > v_server_version THEN
        RAISE EXCEPTION 'NO-GO: Snapshot was captured on PostgreSQL version % which is newer than current server %. Cannot restore forward.', v_snapshot_version, v_server_version;
    END IF;

    -- Snapshot major version must be compatible with restore script
    IF (v_snapshot_version / 10000) <> (v_server_version / 10000) THEN
        -- Cross-major restore allowed only if snapshot is older major and MAINTAIN policy permits
        IF v_snapshot_version >= 170000 AND v_server_version < 170000 THEN
            RAISE EXCEPTION 'NO-GO: Snapshot contains MAINTAIN (PG17+) but current server is PG% (no MAINTAIN support).', v_server_version / 10000;
        END IF;
    END IF;

    IF v_snapshot_age > interval '4 hours' THEN
        RAISE EXCEPTION 'NO-GO: Snapshot age % exceeds 4-hour limit.', v_snapshot_age;
    END IF;

    -- Cross-version MAINTAIN policy
    v_maintain_supported := (v_server_version >= 170000);
    
    IF v_snapshot_maintain AND NOT v_maintain_supported THEN
        RAISE EXCEPTION 'NO-GO: Snapshot contains MAINTAIN (PG17+) but current server is PG% (no MAINTAIN support).', v_server_version / 10000;
    END IF;

    IF NOT v_snapshot_maintain AND v_maintain_supported THEN
        -- Check if current table has MAINTAIN grants
        IF EXISTS (
            SELECT 1 FROM aclexplode(
                (SELECT relacl FROM pg_class c
                 JOIN pg_namespace n ON c.relnamespace = n.oid
                 WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
            ) a
            WHERE a.privilege_type = 'MAINTAIN'
        ) THEN
            RAISE EXCEPTION 'NO-GO: Current table has MAINTAIN grants but snapshot does not. Capture new snapshot on current server.';
        END IF;
    END IF;
END
$$;

-- 0.5 Target object existence and identity check
DO $$
DECLARE
    v_table_oid oid;
    v_table_owner oid;
    v_relkind char;
    v_col_token_hash INT;
    v_col_hash_key_id INT;
BEGIN
    SELECT c.oid, c.relowner, c.relkind INTO v_table_oid, v_table_owner, v_relkind
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NO-GO: Target table app_data.invitations does not exist. Cannot restore privileges.';
    END IF;

    IF v_relkind <> 'r' THEN
        RAISE EXCEPTION 'NO-GO: app_data.invitations is not an ordinary table (relkind=%). Cannot restore privileges.', v_relkind;
    END IF;

    IF v_table_owner IS NULL THEN
        RAISE EXCEPTION 'NO-GO: Table app_data.invitations has no owner. Cannot restore privileges.';
    END IF;

    -- Save identity for comparison after lock
    CREATE TEMP TABLE tmp_v9001_restore_identity (
        table_oid oid NOT NULL,
        table_owner oid NOT NULL
    ) ON COMMIT DROP;
    INSERT INTO tmp_v9001_restore_identity (table_oid, table_owner) VALUES (v_table_oid, v_table_owner);

    -- Verify expected columns exist
    SELECT COUNT(*) INTO v_col_token_hash
    FROM pg_attribute att
    JOIN pg_class c ON att.attrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
      AND att.attname = 'token_hash' AND att.attnum > 0 AND NOT att.attisdropped;

    IF v_col_token_hash = 0 THEN
        RAISE EXCEPTION 'NO-GO: Column token_hash not found on app_data.invitations. Cannot restore column-level privileges.';
    END IF;

    SELECT COUNT(*) INTO v_col_hash_key_id
    FROM pg_attribute att
    JOIN pg_class c ON att.attrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
      AND att.attname = 'hash_key_id' AND att.attnum > 0 AND NOT att.attisdropped;

    IF v_col_hash_key_id = 0 THEN
        RAISE EXCEPTION 'NO-GO: Column hash_key_id not found on app_data.invitations. Cannot restore column-level privileges.';
    END IF;
END
$$;

-- 0.6. Validate snapshot payload before any ACL modification.
DO $$
DECLARE
    v_server_version INT;
    v_snapshot_maintain BOOLEAN;
    v_bad_column_tables TEXT;
    v_missing_columns TEXT;
    v_bad_table_privileges TEXT;
    v_bad_column_privileges TEXT;
    v_maintain_rows BIGINT;
BEGIN
    SELECT server_version_num, maintain_supported
    INTO v_server_version, v_snapshot_maintain
    FROM app_data.v9001_privilege_snapshot_meta
    WHERE migration_version = '9001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NO-GO: Snapshot metadata for V9001 not found.';
    END IF;

    SELECT string_agg(DISTINCT bp.table_name, ', ' ORDER BY bp.table_name)
    INTO v_bad_column_tables
    FROM app_data.v9001_column_privileges_backup bp
    WHERE bp.table_name <> 'invitations';

    IF v_bad_column_tables IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Column privilege backup contains unexpected table_name value(s): %.',
            v_bad_column_tables;
    END IF;

    SELECT string_agg(DISTINCT bp.column_name, ', ' ORDER BY bp.column_name)
    INTO v_missing_columns
    FROM app_data.v9001_column_privileges_backup bp
    LEFT JOIN pg_attribute att
      ON att.attrelid = to_regclass('app_data.invitations')
     AND att.attname = bp.column_name
     AND att.attnum > 0
     AND NOT att.attisdropped
    WHERE att.attname IS NULL;

    IF v_missing_columns IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Column privilege backup references missing column(s) on app_data.invitations: %.',
            v_missing_columns;
    END IF;

    SELECT string_agg(DISTINCT bp.privilege_type, ', ' ORDER BY bp.privilege_type)
    INTO v_bad_table_privileges
    FROM app_data.v9001_table_privileges_backup bp
    WHERE NOT (
        bp.privilege_type IN (
            'SELECT', 'INSERT', 'UPDATE', 'DELETE',
            'TRUNCATE', 'REFERENCES', 'TRIGGER'
        )
        OR (bp.privilege_type = 'MAINTAIN' AND v_server_version >= 170000)
    );

    IF v_bad_table_privileges IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unsupported table privilege type(s) in snapshot: %. MAINTAIN is allowed only on PostgreSQL 17+.',
            v_bad_table_privileges;
    END IF;

    SELECT string_agg(DISTINCT bp.privilege_type, ', ' ORDER BY bp.privilege_type)
    INTO v_bad_column_privileges
    FROM app_data.v9001_column_privileges_backup bp
    WHERE bp.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES');

    IF v_bad_column_privileges IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unsupported column privilege type(s) in snapshot: %.',
            v_bad_column_privileges;
    END IF;

    SELECT count(*) INTO v_maintain_rows
    FROM app_data.v9001_table_privileges_backup bp
    WHERE bp.privilege_type = 'MAINTAIN';

    IF v_maintain_rows > 0 AND NOT v_snapshot_maintain THEN
        RAISE EXCEPTION
            'NO-GO: Snapshot contains MAINTAIN rows but metadata maintain_supported=false.';
    END IF;

    -- 0.6.1. Reject PUBLIC WITH GRANT OPTION rows in both backup tables.
    -- PostgreSQL does not allow granting privileges to PUBLIC WITH GRANT OPTION.
    -- A corrupted or tampered snapshot that contains such rows would fail during
    -- the GRANT phase (section 5/6) after ACL modifications have started.
    -- Reject the snapshot here, before the first ACL REVOKE or GRANT.
    IF EXISTS (
        SELECT 1
        FROM app_data.v9001_table_privileges_backup
        WHERE grantee = 0 AND is_grantable = true
    ) THEN
        RAISE EXCEPTION 'NO-GO: Snapshot contains a forbidden PUBLIC WITH GRANT OPTION table-level privilege row (grantee=0, is_grantable=true). PostgreSQL does not allow PUBLIC grants with grant option. The snapshot payload is invalid; no ACL modifications will be performed.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM app_data.v9001_column_privileges_backup
        WHERE grantee = 0 AND is_grantable = true
    ) THEN
        RAISE EXCEPTION 'NO-GO: Snapshot contains a forbidden PUBLIC WITH GRANT OPTION column-level privilege row (grantee=0, is_grantable=true). PostgreSQL does not allow PUBLIC grants with grant option. The snapshot payload is invalid; no ACL modifications will be performed.';
    END IF;
END
$$;

-- 1. Pre-check: owner-equivalent authority required for ALL ACL operations
-- Supported paths: superuser, direct table owner. Member of owner role is NOT automatically
-- sufficient; SET ROLE must be performed externally by DBA before running this script.
-- pg_has_role(..., 'SET') only checks membership eligibility, not that SET ROLE was executed.
DO $$
DECLARE
    v_table_owner oid;
    v_current_user_name name;
    v_current_user_oid oid;
    v_is_superuser BOOLEAN;
    v_has_multi_grantor BOOLEAN;
BEGIN
    SELECT c.relowner INTO v_table_owner
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    v_current_user_name := current_user;
    SELECT oid INTO v_current_user_oid FROM pg_roles WHERE rolname = v_current_user_name;
    SELECT rolsuper INTO v_is_superuser FROM pg_roles WHERE oid = v_current_user_oid;

    -- Require superuser or direct table owner for any ACL-modifying operation
    -- A regular role without owner authority cannot guarantee full REVOKE/GRANT cycle
    IF NOT (v_is_superuser OR v_current_user_oid = v_table_owner) THEN
        RAISE EXCEPTION 'NO-GO: Session lacks owner-equivalent authority for ACL operations. Required: superuser or direct table owner of app_data.invitations. Current user: %, table owner OID: %.', v_current_user_name, v_table_owner;
    END IF;

    -- Check for multi-grantor ACLs (table-level)
    SELECT EXISTS (
        SELECT 1 FROM aclexplode(
            (SELECT relacl FROM pg_class c
             JOIN pg_namespace n ON c.relnamespace = n.oid
             WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
        ) a
        GROUP BY a.grantee, a.privilege_type
        HAVING COUNT(DISTINCT a.grantor) > 1
    ) INTO v_has_multi_grantor;

    -- Also check column-level
    IF NOT v_has_multi_grantor THEN
        SELECT EXISTS (
            SELECT 1 FROM pg_attribute att
            JOIN pg_class c ON att.attrelid = c.oid
            JOIN pg_namespace n ON c.relnamespace = n.oid
            CROSS JOIN LATERAL aclexplode(att.attacl) a
            WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
              AND att.attnum > 0 AND NOT att.attisdropped AND att.attacl IS NOT NULL
            GROUP BY a.grantee, att.attname, a.privilege_type
            HAVING COUNT(DISTINCT a.grantor) > 1
        ) INTO v_has_multi_grantor;
    END IF;

    -- If multi-grantor ACLs exist and session is not superuser/owner, NO-GO before any REVOKE
    IF v_has_multi_grantor AND NOT (v_is_superuser OR v_current_user_oid = v_table_owner) THEN
        RAISE EXCEPTION 'NO-GO: Multi-grantor ACLs detected. Session must be superuser or table owner to clear them. Current user: %, table owner OID: %.', v_current_user_name, v_table_owner;
    END IF;
END
$$;

-- Lock target table to protect identity against DROP/ALTER during ACL modification
-- ACCESS EXCLUSIVE conflicts with all other lock modes
LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE;

-- Re-verify table identity after lock (owner/OID could have changed)
-- Compare with values captured before lock (§0.5)
DO $$
DECLARE
    v_table_oid oid;
    v_table_owner oid;
BEGIN
    -- Re-read after lock
    SELECT c.oid, c.relowner INTO v_table_oid, v_table_owner
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NO-GO: Table app_data.invitations disappeared after lock.';
    END IF;

    IF v_table_oid <> (SELECT table_oid FROM tmp_v9001_restore_identity) OR
       v_table_owner <> (SELECT table_owner FROM tmp_v9001_restore_identity) THEN
        RAISE EXCEPTION 'NO-GO: identity changed between check and lock (OID: %->%, owner: %->%).',
            (SELECT table_oid FROM tmp_v9001_restore_identity), v_table_oid,
            (SELECT table_owner FROM tmp_v9001_restore_identity), v_table_owner;
    END IF;
END
$$;

-- 2. Pre-check: grantee OID/name consistency and resolvable roles.
--    PUBLIC must be represented by grantee OID 0 and literal name PUBLIC.
--    Named grantee roles must still exist with exactly the OID captured in the
--    snapshot, because GRANT in sections 5/6 targets the grantee by name.
--    The historical grantor is audit data only: restoring effective privileges
--    issues fresh GRANTs from the current subject, so a missing historical
--    grantor role does NOT block restore. It is reported as NOTICE for audit.
DO $$
DECLARE
    v_bad_grantees TEXT;
    v_missing_grantors TEXT;
BEGIN
    -- 2.1 Grantee validation (blocking): every grantee OID must resolve.
    SELECT string_agg(
               DISTINCT s.grantee_name || ' (OID ' || s.grantee::text || ')',
               ', '
           )
    INTO v_bad_grantees
    FROM (
        SELECT grantee, grantee_name FROM app_data.v9001_table_privileges_backup
        UNION
        SELECT grantee, grantee_name FROM app_data.v9001_column_privileges_backup
    ) s
    LEFT JOIN pg_roles pg ON pg.oid = s.grantee
    WHERE (s.grantee = 0 AND s.grantee_name <> 'PUBLIC')
       OR (s.grantee <> 0 AND (
              pg.oid IS NULL
              OR pg.rolname <> s.grantee_name
              OR s.grantee_name = 'PUBLIC'
          ));

    IF v_bad_grantees IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Unresolvable or OID/name-inconsistent grantee(s) in snapshot: %. Cannot restore privileges.',
            v_bad_grantees;
    END IF;

    -- 2.2 Missing historical grantor roles (audit NOTICE, NOT blocking).
    -- A grantor OID that no longer exists in pg_roles means the snapshot
    -- references a role that was dropped between Save and Restore. This does
    -- not prevent restoring effective privileges: sections 5/6 issue GRANTs
    -- from the current subject (owner/superuser), and section 8 (grantor
    -- audit) records the historical grantor differences separately.
    SELECT string_agg(DISTINCT g.grantor::text, ', ' ORDER BY g.grantor::text)
    INTO v_missing_grantors
    FROM (
        SELECT DISTINCT grantor FROM app_data.v9001_table_privileges_backup
        UNION
        SELECT DISTINCT grantor FROM app_data.v9001_column_privileges_backup
    ) g
    WHERE g.grantor <> 0
      AND NOT EXISTS (SELECT 1 FROM pg_roles r WHERE r.oid = g.grantor);

    IF v_missing_grantors IS NOT NULL THEN
        RAISE NOTICE
            'V9001 RESTORE AUDIT: Snapshot references historical grantor OID(s) that no longer exist in pg_roles: %. This does NOT block restore — effective privileges are re-granted by the current subject; see section 8 grantor audit for details.',
            v_missing_grantors;
    END IF;
END
$$;

-- 3. Pre-check: live ACL validation before any REVOKE.
--    The authoritative dependent-grant-option check cannot be performed with a
--    pure SQL pre-query: PostgreSQL does not expose the full grant-option
--    chain that REVOKE RESTRICT will follow, and one grantee may appear in
--    the live ACL with several distinct grantors (the Save SQL captures every
--    aclexplode row without filtering by grantor — see save_privileges_v9001
--    lines 189–250). Therefore:
--      3.1 flags PUBLIC WITH GRANT OPTION rows in the current live ACL
--          (defensive; such entries are invalid in PostgreSQL and cannot be
--          captured by a valid Save, so they indicate a tampered or
--          inconsistent live ACL and must be reported before REVOKE);
--      3.2 does NOT reject ordinary PUBLIC entries — they are handled by the
--          REVOKE loop in section 4 and by the GRANT loop in section 5/6,
--          consistent with the accepted Save/Restore contract.
--    Missing historical grantor roles in the snapshot are reported as NOTICE
--    in section 2.2 and do NOT block restore.
--    If a real REVOKE RESTRICT failure occurs, section 4 catches it and
--    re-raises with precise diagnostics (sqlerrcode, sqlerrm, grantee,
--    grantor, privilege, level, offending ACL rows). Section 4b then asserts
--    that no residual foreign-grantor ACL entries remain before GRANTs run.
--    The transaction rolls back on any failure; metadata and backup tables
--    are only committed in section 9. CASCADE is never used.
DO $$
DECLARE
    v_public_grantable_entries TEXT;
BEGIN
    -- 3.1 PUBLIC WITH GRANT OPTION in the live ACL (defensive check).
    -- PostgreSQL does not allow GRANT ... TO PUBLIC WITH GRANT OPTION, so a
    -- valid live ACL cannot contain such rows. If one is found it indicates a
    -- corrupted or tampered live ACL state and is reported before REVOKE.
    SELECT string_agg(
               DISTINCT
                   CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                        ELSE a.grantee::regrole::text END ||
                   '|' || a.privilege_type ||
                   '|grantor=' || a.grantor::regrole::text ||
                   '|is_grantable=' || a.is_grantable::text,
               ', '
           )
    INTO v_public_grantable_entries
    FROM aclexplode(
        (SELECT relacl FROM pg_class c
         JOIN pg_namespace n ON c.relnamespace = n.oid
         WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
    ) a
    WHERE a.grantee = 0 AND a.is_grantable = true;

    -- Column-level PUBLIC WITH GRANT OPTION.
    IF v_public_grantable_entries IS NULL THEN
        SELECT string_agg(
                   DISTINCT
                       'PUBLIC|' || a.privilege_type || '|' ||
                       att.attname::text ||
                       '|grantor=' || a.grantor::regrole::text ||
                       '|is_grantable=' || a.is_grantable::text,
                   ', '
               )
        INTO v_public_grantable_entries
        FROM pg_attribute att
        JOIN pg_class c ON att.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
          AND att.attnum > 0 AND NOT att.attisdropped
          AND att.attacl IS NOT NULL
          AND a.grantee = 0 AND a.is_grantable = true;
    END IF;

    IF v_public_grantable_entries IS NOT NULL THEN
        RAISE EXCEPTION
            'NO-GO: Live ACL on app_data.invitations contains PUBLIC WITH GRANT OPTION entries: %. PostgreSQL does not allow GRANT ... TO PUBLIC WITH GRANT OPTION; this entry indicates a corrupted or tampered live ACL state. Restore aborted before any ACL change.',
            v_public_grantable_entries;
    END IF;
END
$$;

-- 4. REVOKE all existing privileges (column-level FIRST, then table-level)
-- PostgreSQL semantics: REVOKE on a table removes column-level grants for the
-- same privilege; column-level REVOKE does not affect table-level grants.
-- Column-first avoids double-revoke errors.
--
-- RESTRICT policy: CASCADE is never used. If a REVOKE RESTRICT fails
-- (typically sqlerrcode 42501 because a dependent grant-option chain
-- prevents removal), the exception is caught and re-raised with a precise
-- diagnostic that includes sqlerrcode, sqlerrm, the affected grantee,
-- grantor, privilege, level, and the offending ACL rows still present.
-- The enclosing transaction is then rolled back; metadata and backup
-- tables are untouched (they are only committed in section 9).
--
-- Syntax: REVOKE privilege (column) ON schema.table FROM role;
-- (PUBLIC handled as keyword, not quoted). Privilege types are allow-list
-- checked before substitution (not %I); role and column identifiers are
-- formatted through %I.
DO $$
DECLARE
    v_rec RECORD;
    v_server_version INT;
    v_priv_valid BOOLEAN;
    v_cur_table_acl ACLITEM[];
    v_cur_col_acl   ACLITEM[];
    v_offending     TEXT;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;

    -- Column-level REVOKE first (more specific).
    FOR v_rec IN
        SELECT
            att.attname,
            a.grantee,
            a.grantor,
            a.privilege_type,
            a.is_grantable,
            CASE
                WHEN a.grantee = 0 THEN 'PUBLIC'
                ELSE r.rolname::text
            END AS grantee_name
        FROM pg_attribute att
        JOIN pg_class c ON att.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        LEFT JOIN pg_roles r ON r.oid = a.grantee
        WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
          AND att.attnum > 0 AND NOT att.attisdropped AND att.attacl IS NOT NULL
    LOOP
        SELECT (v_rec.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES'))
        INTO v_priv_valid;

        IF NOT v_priv_valid THEN
            RAISE EXCEPTION 'NO-GO: Unsupported column privilege type % in current ACL. Cannot REVOKE safely.', v_rec.privilege_type;
        END IF;

        BEGIN
            IF v_rec.grantee = 0 THEN
                EXECUTE format('REVOKE %s (%I) ON app_data.invitations FROM PUBLIC RESTRICT',
                               v_rec.privilege_type, v_rec.attname);
            ELSE
                EXECUTE format('REVOKE %s (%I) ON app_data.invitations FROM %I RESTRICT',
                               v_rec.privilege_type, v_rec.attname, v_rec.grantee_name);
            END IF;
        EXCEPTION
            WHEN OTHERS THEN
                SELECT att.attacl INTO v_cur_col_acl
                FROM pg_attribute att
                JOIN pg_class c ON att.attrelid = c.oid
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
                  AND att.attname = v_rec.attname
                  AND att.attnum > 0 AND NOT att.attisdropped;

                SELECT string_agg(
                           DISTINCT
                               CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                                    ELSE a.grantee::regrole::text END ||
                               '|' || a.grantor::regrole::text || '|' ||
                               a.privilege_type || '|' ||
                               a.is_grantable::text,
                           ', '
                       )
                INTO v_offending
                FROM aclexplode(v_cur_col_acl) a
                WHERE a.grantee = v_rec.grantee
                  AND a.grantor = v_rec.grantor
                  AND a.privilege_type = v_rec.privilege_type;

                RAISE EXCEPTION
                    'RESTRICT REVOKE FAILED at column-level stage: privilege=%, column=%, grantee=%, grantor=%, sqlerrcode=%, message=%. Offending ACL row(s) still present on the column after the attempted REVOKE: %. The enclosing transaction will be rolled back; metadata and backup tables are untouched.',
                    v_rec.privilege_type, v_rec.attname,
                    CASE WHEN v_rec.grantee = 0 THEN 'PUBLIC' ELSE v_rec.grantee_name END,
                    v_rec.grantor::regrole::text,
                    SQLERRCODE, SQLERRM,
                    COALESCE(v_offending, 'none found — the entry was partially or fully removed but RESTRICT still reported a dependent grant-option chain; inspect the live ACL manually.');
        END;
    END LOOP;

    -- Table-level REVOKE (broad; also clears any remaining column grants for
    -- the same privilege that were not already removed in the column loop).
    FOR v_rec IN
        SELECT
            a.grantee,
            a.grantor,
            a.privilege_type,
            a.is_grantable,
            CASE
                WHEN a.grantee = 0 THEN 'PUBLIC'
                ELSE r.rolname::text
            END AS grantee_name
        FROM aclexplode(
            (SELECT relacl FROM pg_class c
             JOIN pg_namespace n ON c.relnamespace = n.oid
             WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
        ) a
        LEFT JOIN pg_roles r ON r.oid = a.grantee
    LOOP
        SELECT (
            v_rec.privilege_type IN (
                'SELECT', 'INSERT', 'UPDATE', 'DELETE',
                'TRUNCATE', 'REFERENCES', 'TRIGGER'
            )
            OR (v_rec.privilege_type = 'MAINTAIN' AND v_server_version >= 170000)
        )
        INTO v_priv_valid;

        IF NOT v_priv_valid THEN
            RAISE EXCEPTION 'NO-GO: Unsupported table privilege type % in current ACL. Cannot REVOKE safely.', v_rec.privilege_type;
        END IF;

        BEGIN
            IF v_rec.grantee = 0 THEN
                EXECUTE format('REVOKE %s ON app_data.invitations FROM PUBLIC RESTRICT',
                               v_rec.privilege_type);
            ELSE
                EXECUTE format('REVOKE %s ON app_data.invitations FROM %I RESTRICT',
                               v_rec.privilege_type, v_rec.grantee_name);
            END IF;
        EXCEPTION
            WHEN OTHERS THEN
                SELECT relacl INTO v_cur_table_acl
                FROM pg_class c
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = 'app_data' AND c.relname = 'invitations';

                SELECT string_agg(
                           DISTINCT
                               CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                                    ELSE a.grantee::regrole::text END ||
                               '|' || a.grantor::regrole::text || '|' ||
                               a.privilege_type || '|' ||
                               a.is_grantable::text,
                           ', '
                       )
                INTO v_offending
                FROM aclexplode(v_cur_table_acl) a
                WHERE a.grantee = v_rec.grantee
                  AND a.grantor = v_rec.grantor
                  AND a.privilege_type = v_rec.privilege_type;

                RAISE EXCEPTION
                    'RESTRICT REVOKE FAILED at table-level stage: privilege=%, grantee=%, grantor=%, sqlerrcode=%, message=%. Offending ACL row(s) still present on the table after the attempted REVOKE: %. The enclosing transaction will be rolled back; metadata and backup tables are untouched.',
                    v_rec.privilege_type,
                    CASE WHEN v_rec.grantee = 0 THEN 'PUBLIC' ELSE v_rec.grantee_name END,
                    v_rec.grantor::regrole::text,
                    SQLERRCODE, SQLERRM,
                    COALESCE(v_offending, 'none found — the entry was partially or fully removed but RESTRICT still reported a dependent grant-option chain; inspect the live ACL manually.');
        END;
    END LOOP;
END
$$;

-- 4b. Post-REVOKE residual ACL check.
-- The REVOKE loop (section 4) executes as the current subject, which section 1
-- has proven to be a superuser or the direct table owner. Under owner authority
-- a plain REVOKE <priv> ON <table> FROM <grantee> clears ALL recorded grantors'
-- entries for that grantee/privilege (see PostgreSQL REVOKE docs: the owner's
-- inherent grant options apply to every ACL entry on the object). Under
-- superuser authority all entries are removable.
--
-- Nevertheless, a successful REVOKE loop does NOT by itself prove that the
-- residual ACL state is clean: a REVOKE that errored would have aborted the
-- whole transaction via the EXCEPTION handlers in section 4, so reaching 4b
-- means every REVOKE statement reported success. The residual check is a
-- belt-and-suspenders assertion that no ACL entry remains at all after the
-- REVOKE phase. If any entry survives (for any grantee, any privilege, any
-- grantor — e.g. due to a concurrent grant that bypassed the ACCESS EXCLUSIVE
-- lock, which is impossible while the lock is held, or due to an unanticipated
-- PostgreSQL behavior), restore is aborted with a rollback BEFORE the GRANT
-- phase (section 5/6) and BEFORE metadata/backup cleanup (section 9).
-- This guarantees that the post-restore effective privilege set contains only
-- entries issued by the current subject — no unexpected foreign-grantor grants
-- survive.
DO $$
DECLARE
    v_residual_table TEXT;
    v_residual_column TEXT;
BEGIN
    SELECT string_agg(
               DISTINCT
                   CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                        ELSE a.grantee::regrole::text END ||
                   '|' || a.grantor::regrole::text || '|' ||
                   a.privilege_type || '|' ||
                   a.is_grantable::text,
               ', '
           )
    INTO v_residual_table
    FROM aclexplode(
        (SELECT relacl FROM pg_class c
         JOIN pg_namespace n ON c.relnamespace = n.oid
         WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
    ) a;

    SELECT string_agg(
               DISTINCT
                   att.attname::text || '|' ||
                   CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                        ELSE a.grantee::regrole::text END ||
                   '|' || a.grantor::regrole::text || '|' ||
                   a.privilege_type || '|' ||
                   a.is_grantable::text,
               ', '
           )
    INTO v_residual_column
    FROM pg_attribute att
    JOIN pg_class c ON att.attrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    CROSS JOIN LATERAL aclexplode(att.attacl) a
    WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
      AND att.attnum > 0 AND NOT att.attisdropped
      AND att.attacl IS NOT NULL;

    IF v_residual_table IS NOT NULL OR v_residual_column IS NOT NULL THEN
        RAISE EXCEPTION
            'RESTORE ABORTED BEFORE GRANT PHASE: residual ACL entries remain after the RESTRICT REVOKE loop. Table-level: %, Column-level: %. Every REVOKE in section 4 reported success, but these entries survived. This may indicate an unanticipated PostgreSQL behavior or a concurrent grant that bypassed the ACCESS EXCLUSIVE lock (which is impossible while the lock is held). Transaction will be rolled back; metadata and backup tables are untouched. Investigate the live ACL manually before re-running restore.',
            COALESCE(v_residual_table, 'none'),
            COALESCE(v_residual_column, 'none');
    END IF;
END
$$;

-- 5. GRANT from backup (table-level)
-- Privilege type from backup is validated against allow-list at capture time; 
-- restore uses the stored text directly after re-validating against supported set.
DO $$
DECLARE
    v_rec RECORD;
    v_priv_valid BOOLEAN;
    v_server_version INT;
BEGIN
    SELECT current_setting('server_version_num')::int INTO v_server_version;

    FOR v_rec IN
        SELECT grantee_name, privilege_type, is_grantable
        FROM app_data.v9001_table_privileges_backup
    LOOP
        -- Privilege keywords are allow-listed and substituted as SQL keywords (%s),
        -- never quoted as identifiers.
        SELECT (
            v_rec.privilege_type IN (
                'SELECT', 'INSERT', 'UPDATE', 'DELETE',
                'TRUNCATE', 'REFERENCES', 'TRIGGER'
            )
            OR (v_rec.privilege_type = 'MAINTAIN' AND v_server_version >= 170000)
        )
        INTO v_priv_valid;

        IF NOT v_priv_valid THEN
            RAISE EXCEPTION 'NO-GO: Unsupported privilege type % in snapshot. Cannot restore.', v_rec.privilege_type;
        END IF;

        IF v_rec.grantee_name = 'PUBLIC' THEN
            IF v_rec.is_grantable THEN
                EXECUTE format('GRANT %s ON app_data.invitations TO PUBLIC WITH GRANT OPTION', v_rec.privilege_type);
            ELSE
                EXECUTE format('GRANT %s ON app_data.invitations TO PUBLIC', v_rec.privilege_type);
            END IF;
        ELSE
            IF v_rec.is_grantable THEN
                EXECUTE format('GRANT %s ON app_data.invitations TO %I WITH GRANT OPTION', v_rec.privilege_type, v_rec.grantee_name);
            ELSE
                EXECUTE format('GRANT %s ON app_data.invitations TO %I', v_rec.privilege_type, v_rec.grantee_name);
            END IF;
        END IF;
    END LOOP;
END
$$;

-- 6. GRANT from backup (column-level)
-- Syntax: GRANT privilege (column) ON schema.table TO role;  (PUBLIC handled as keyword)
DO $$
DECLARE
    v_rec RECORD;
    v_priv_valid BOOLEAN;
BEGIN
    FOR v_rec IN 
        SELECT grantee_name, column_name, privilege_type, is_grantable
        FROM app_data.v9001_column_privileges_backup
    LOOP
        -- Column-level privileges do not include MAINTAIN; only SELECT/INSERT/UPDATE/REFERENCES
        SELECT (v_rec.privilege_type IN ('SELECT','INSERT','UPDATE','REFERENCES'))
        INTO v_priv_valid;

        IF NOT v_priv_valid THEN
            RAISE EXCEPTION 'NO-GO: Unsupported column-level privilege type % in snapshot. Cannot restore.', v_rec.privilege_type;
        END IF;

        IF v_rec.grantee_name = 'PUBLIC' THEN
            IF v_rec.is_grantable THEN
                EXECUTE format('GRANT %s (%I) ON app_data.invitations TO PUBLIC WITH GRANT OPTION', v_rec.privilege_type, v_rec.column_name);
            ELSE
                EXECUTE format('GRANT %s (%I) ON app_data.invitations TO PUBLIC', v_rec.privilege_type, v_rec.column_name);
            END IF;
        ELSE
            IF v_rec.is_grantable THEN
                EXECUTE format('GRANT %s (%I) ON app_data.invitations TO %I WITH GRANT OPTION', v_rec.privilege_type, v_rec.column_name, v_rec.grantee_name);
            ELSE
                EXECUTE format('GRANT %s (%I) ON app_data.invitations TO %I', v_rec.privilege_type, v_rec.column_name, v_rec.grantee_name);
            END IF;
        END IF;
    END LOOP;
END
$$;

-- 7. Verification: normalized effective privilege set comparison.
-- PostgreSQL may distribute the same effective privilege across several
-- ACL rows with different grantors (e.g. a re-grant by the owner after a
-- REVOKE). The effective key is therefore normalized to
-- (scope, grantee, privilege_type), and the effective grant option is the
-- logical disjunction (bool_or) of is_grantable across all rows that share
-- that key. The comparison is grantor-blind:
--   * it accepts an equivalent effective set regardless of how ACL rows are
--     distributed between grantors (no false FAIL);
--   * it still detects a missing effective privilege (a key present in the
--     snapshot but absent from the live ACL);
--   * it still detects an extra effective privilege (a live key absent from
--     the snapshot) — section 4b guarantees that such keys can only be
--     entries issued by the current subject;
--   * a plain GRANT cannot mask a missing WITH GRANT OPTION, because the
--     bool_or grant-option flag is compared independently: backup
--     grantable=true vs live grantable=false is a real divergence.
-- Historical grantor identity is NOT verified here; it is audited separately
-- in section 8.
DO $$
DECLARE
    v_missing_table INT;
    v_extra_table INT;
    v_missing_column INT;
    v_extra_column INT;
BEGIN
    -- Table-level: missing effective privileges (in snapshot, not in live ACL)
    SELECT COUNT(*) INTO v_missing_table
    FROM (
        SELECT grantee, privilege_type, bool_or(is_grantable) AS grantable
        FROM app_data.v9001_table_privileges_backup
        GROUP BY grantee, privilege_type
    ) bp
    WHERE NOT EXISTS (
        SELECT 1
        FROM (
            SELECT a.grantee, a.privilege_type,
                   bool_or(a.is_grantable) AS grantable
            FROM aclexplode(
                (SELECT relacl FROM pg_class c
                 JOIN pg_namespace n ON c.relnamespace = n.oid
                 WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
            ) a
            GROUP BY a.grantee, a.privilege_type
        ) cur
        WHERE cur.grantee = bp.grantee
          AND cur.privilege_type = bp.privilege_type
          AND cur.grantable = bp.grantable
    );

    -- Table-level: extra effective privileges (in live ACL, not in snapshot)
    SELECT COUNT(*) INTO v_extra_table
    FROM (
        SELECT a.grantee, a.privilege_type,
               bool_or(a.is_grantable) AS grantable
        FROM aclexplode(
            (SELECT relacl FROM pg_class c
             JOIN pg_namespace n ON c.relnamespace = n.oid
             WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
        ) a
        GROUP BY a.grantee, a.privilege_type
    ) cur
    WHERE NOT EXISTS (
        SELECT 1
        FROM (
            SELECT grantee, privilege_type, bool_or(is_grantable) AS grantable
            FROM app_data.v9001_table_privileges_backup
            GROUP BY grantee, privilege_type
        ) bp
        WHERE bp.grantee = cur.grantee
          AND bp.privilege_type = cur.privilege_type
          AND bp.grantable = cur.grantable
    );

    -- Column-level: missing effective privileges
    SELECT COUNT(*) INTO v_missing_column
    FROM (
        SELECT column_name, grantee, privilege_type,
               bool_or(is_grantable) AS grantable
        FROM app_data.v9001_column_privileges_backup
        GROUP BY column_name, grantee, privilege_type
    ) bp
    WHERE NOT EXISTS (
        SELECT 1
        FROM (
            SELECT att.attname AS column_name,
                   a.grantee, a.privilege_type,
                   bool_or(a.is_grantable) AS grantable
            FROM pg_attribute att
            JOIN pg_class c ON att.attrelid = c.oid
            JOIN pg_namespace n ON c.relnamespace = n.oid
            CROSS JOIN LATERAL aclexplode(att.attacl) a
            WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
              AND att.attnum > 0 AND NOT att.attisdropped
              AND att.attacl IS NOT NULL
            GROUP BY att.attname, a.grantee, a.privilege_type
        ) cur
        WHERE cur.column_name = bp.column_name
          AND cur.grantee = bp.grantee
          AND cur.privilege_type = bp.privilege_type
          AND cur.grantable = bp.grantable
    );

    -- Column-level: extra effective privileges
    SELECT COUNT(*) INTO v_extra_column
    FROM (
        SELECT att.attname AS column_name,
               a.grantee, a.privilege_type,
               bool_or(a.is_grantable) AS grantable
        FROM pg_attribute att
        JOIN pg_class c ON att.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
          AND att.attnum > 0 AND NOT att.attisdropped
          AND att.attacl IS NOT NULL
        GROUP BY att.attname, a.grantee, a.privilege_type
    ) cur
    WHERE NOT EXISTS (
        SELECT 1
        FROM (
            SELECT column_name, grantee, privilege_type,
                   bool_or(is_grantable) AS grantable
            FROM app_data.v9001_column_privileges_backup
            GROUP BY column_name, grantee, privilege_type
        ) bp
        WHERE bp.column_name = cur.column_name
          AND bp.grantee = cur.grantee
          AND bp.privilege_type = cur.privilege_type
          AND bp.grantable = cur.grantable
    );

    IF (v_missing_table + v_extra_table + v_missing_column + v_extra_column) > 0 THEN
        RAISE EXCEPTION 'PRIVILEGE VERIFICATION FAILED (normalized effective set): Missing table=%, Extra table=%, Missing column=%, Extra column=%',
            v_missing_table, v_extra_table, v_missing_column, v_extra_column;
    END IF;
END
$$;

-- 8. Grantor Audit (separate for table and column, audit only)
-- Symmetric comparison: missing + extra grantor records, including is_grantable
DO $$
DECLARE
    v_table_missing_grantor INT;
    v_table_extra_grantor INT;
    v_column_missing_grantor INT;
    v_column_extra_grantor INT;
BEGIN
    -- Table-level: missing grantor records (in backup but not in current)
    SELECT COUNT(*) INTO v_table_missing_grantor
    FROM (
        SELECT grantee, privilege_type, grantor, is_grantable FROM app_data.v9001_table_privileges_backup
        EXCEPT
        SELECT a.grantee, a.privilege_type, a.grantor, a.is_grantable
        FROM aclexplode(
            (SELECT relacl FROM pg_class c
             JOIN pg_namespace n ON c.relnamespace = n.oid
             WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
        ) a
    ) x;

    -- Table-level: extra grantor records (in current but not in backup)
    SELECT COUNT(*) INTO v_table_extra_grantor
    FROM (
        SELECT a.grantee, a.privilege_type, a.grantor, a.is_grantable
        FROM aclexplode(
            (SELECT relacl FROM pg_class c
             JOIN pg_namespace n ON c.relnamespace = n.oid
             WHERE n.nspname = 'app_data' AND c.relname = 'invitations')
        ) a
        EXCEPT
        SELECT grantee, privilege_type, grantor, is_grantable FROM app_data.v9001_table_privileges_backup
    ) x;

    -- Column-level: missing grantor records
    SELECT COUNT(*) INTO v_column_missing_grantor
    FROM (
        SELECT bp.grantee, bp.column_name, bp.privilege_type, bp.grantor, bp.is_grantable
        FROM app_data.v9001_column_privileges_backup bp
        EXCEPT
        SELECT a.grantee, att.attname, a.privilege_type, a.grantor, a.is_grantable
        FROM pg_attribute att
        JOIN pg_class c ON att.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
          AND att.attnum > 0 AND NOT att.attisdropped AND att.attacl IS NOT NULL
    ) x;

    -- Column-level: extra grantor records
    SELECT COUNT(*) INTO v_column_extra_grantor
    FROM (
        SELECT a.grantee, att.attname, a.privilege_type, a.grantor, a.is_grantable
        FROM pg_attribute att
        JOIN pg_class c ON att.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        CROSS JOIN LATERAL aclexplode(att.attacl) a
        WHERE n.nspname = 'app_data' AND c.relname = 'invitations'
          AND att.attnum > 0 AND NOT att.attisdropped AND att.attacl IS NOT NULL
        EXCEPT
        SELECT bp.grantee, bp.column_name, bp.privilege_type, bp.grantor, bp.is_grantable
        FROM app_data.v9001_column_privileges_backup bp
    ) x;

    IF v_table_missing_grantor > 0 OR v_table_extra_grantor > 0 OR v_column_missing_grantor > 0 OR v_column_extra_grantor > 0 THEN
        RAISE NOTICE 'GRANTOR AUDIT: Table missing=%, extra=%; Column missing=%, extra=%. (Audit only; effective set verified)', 
            v_table_missing_grantor, v_table_extra_grantor, v_column_missing_grantor, v_column_extra_grantor;
    ELSE
        RAISE NOTICE 'GRANTOR AUDIT: No grantor differences recorded (audit only). Grantor identity is NOT restored — only effective privilege set is verified.';
    END IF;
END
$$;

-- 9. Mark snapshot consumed and drop backup tables only after successful verification.
DO $$
DECLARE
    v_updated BIGINT;
BEGIN
    UPDATE app_data.v9001_privilege_snapshot_meta
    SET status = 'CONSUMED'
    WHERE migration_version = '9001'
      AND status = 'VALID';

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated <> 1 THEN
        RAISE EXCEPTION
            'NO-GO: Expected to consume exactly one VALID V9001 metadata row; updated %.',
            v_updated;
    END IF;

    DROP TABLE app_data.v9001_table_privileges_backup;
    DROP TABLE app_data.v9001_column_privileges_backup;
END
$$;

COMMIT;
