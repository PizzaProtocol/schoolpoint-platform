# V9001 Runbook — Token Security Migration (Stage 2, Task 2.5)

**Version:** 4.9 (Revision 11 — Restore SQL synchronization: JOIN order fix in section 4 column-level REVOKE loop (CROSS JOIN LATERAL before LEFT JOIN pg_roles), column-level GRANT/REVOKE grammar corrected in documentation, status aligned to READY FOR INDEPENDENT STATIC REVIEW; shared advisory lock, payload validation incl. PUBLIC WITH GRANT OPTION, owner-equivalent authority, ACCESS EXCLUSIVE lock + OID re-verify, RESTRICT REVOKE loops with precise error diagnostics, post-REVOKE residual ACL check, normalized grantor-blind effective-privilege verification, symmetric grantor audit, backup cleanup after successful verification; Rollback SQL explicit COMMIT)
**Status:** READY FOR INDEPENDENT STATIC REVIEW (pending DBA prerequisites)
**Migration:** `V9001__constrain_token_hash.sql`
**Target Table:** `app_data.invitations`
**Schema:** `app_data`

---

## 0. PREREQUISITES & WRITE ISOLATION

### 0.1 Mandatory Write Freeze — External Procedural Stop (Corrected per Comment 1.1)
**SQL checks are HEURISTIC ONLY. They do NOT prove absence of writers.**

Before starting **any** step in this runbook:

1. **External procedural stop of ALL application instances** that can write to `app_data.invitations`:
   - API servers
   - Background workers
   - Scheduled jobs
   - Any other processes with DB write access
   - **DBA must confirm in writing** that all writers are stopped before proceeding.

2. **Heuristic verification (NOT a guarantee):**
   ```sql
   -- Active connections from known app roles
   SELECT pid, usename, application_name, client_addr, state, query_start, query
   FROM pg_stat_activity
   WHERE datname = current_database()
     AND pid <> pg_backend_pid()
     AND usename IN ('app_user', 'api_user', 'migration_user')
     AND state IN ('active', 'idle in transaction', 'idle in transaction (aborted)')
     AND (query ILIKE '%invitations%' OR query = '');
   ```
   Result must be **0 rows**. If non-zero, investigate before proceeding.

3. **Heuristic lock check (granted = true only):**
   ```sql
   SELECT l.pid, l.mode, l.granted, a.usename, a.application_name, a.state
   FROM pg_locks l
   JOIN pg_class c ON l.relation = c.oid
   JOIN pg_namespace n ON c.relnamespace = n.oid
   JOIN pg_stat_activity a ON l.pid = a.pid
   WHERE n.nspname = 'app_data'
     AND c.relname = 'invitations'
     AND l.mode IN ('RowExclusiveLock', 'ShareUpdateExclusiveLock', 'ShareRowExclusiveLock', 'ExclusiveLock', 'AccessExclusiveLock')
     AND l.granted = true
     AND l.pid <> pg_backend_pid();
   ```
   Result must be **0 rows**. If non-zero, investigate before proceeding.

4. **Superuser/owner bypass:** `REVOKE` does NOT block superusers or table owners.
   DBA must confirm no such processes write to `invitations` during maintenance.

> ⚠️ **No advisory locks except the shared transactional `pg_advisory_xact_lock` taken by both `save_privileges_v9001.sql` and `restore_privileges_v9001.sql` (described in §0.2), no `pg_ctl promote`, no custom locking schemes.**  
> Write freeze = **external procedural stop** + heuristic verification + REVOKE with effective privilege restoration.
> 
> **Note:** The `save_privileges_v9001.sql` script performs read-only validation (PostgreSQL version check, target table identity check) **before** taking `LOCK TABLE app_data.invitations IN ACCESS SHARE MODE`. This ACCESS SHARE lock protects table identity against DROP/ALTER during the capture transaction but does NOT block DML. The **full procedural write freeze (external stop of all application writers) must be completed before invoking the script**, as the read-only validation steps do not require write isolation but all subsequent capture steps do.

### 0.2 Privilege Save/Restore — Effective Privilege Set (Corrected per Comment 1.2, Revision 10)
**Standard `REVOKE ... FROM role` does NOT preserve column-level grants or `WITH GRANT OPTION`.**
The procedure saves and restores the **effective privilege set** using system catalogs (`pg_class.relacl`, `pg_attribute.attacl`), not `information_schema` alone.
It does **not** restore the identity of every original ACL entry or its grantor — see §0.6.

**Supported servers:** PostgreSQL **14–18 only** (numeric `server_version_num` 140000–189999). PostgreSQL 19+ is **blocked**.
`MAINTAIN` is supported starting with **PostgreSQL 17** (`server_version_num >= 170000`); on PG14–16 it is never present in allow-lists and never used as a privilege.

**Artifacts created:**
- `app_data.v9001_table_privileges_backup` — table-level ACL snapshot, PK `(grantee, privilege_type, grantor)`
- `app_data.v9001_column_privileges_backup` — column-level ACL snapshot, PK `(grantee, table_name, column_name, privilege_type, grantor)`
- `app_data.v9001_privilege_snapshot_meta` — `snapshot_id`, `migration_version`, `captured_at`, `status = VALID`, `server_version_num`, `maintain_supported`; PK `(snapshot_id)`; UNIQUE `(migration_version)`; CHECK `status IN ('VALID','CONSUMED')`
- `/tmp/v9001_table_privileges.csv`, `/tmp/v9001_column_privileges.csv` — audit export including grantor (optional, see §0.2.3)

**Protocol (transactional):**

**Step 1. Advisory lock & target table lock (serialization + identity protection):**
The `save_privileges_v9001.sql` script opens with:
1. `SELECT pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore'))` — transaction-scoped advisory lock to serialize concurrent runs.
2. Target table existence/identity check (`to_regclass`, relkind='r', owner not null).
3. `LOCK TABLE app_data.invitations IN ACCESS SHARE MODE` — protects against DROP/ALTER during capture. **Does NOT block DML**; write freeze remains procedural (see §0.1).

The `restore_privileges_v9001.sql` script:
1. Takes the **same** shared advisory lock as the Save SQL: `SELECT pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore'))` — serializes concurrent Save/Restore runs.
2. Validates snapshot payload (schema, PK, identity, version gate, MAINTAIN policy, **rejects `grantee = 0 AND is_grantable = true` PUBLIC WITH GRANT OPTION rows in both backup tables**) before any ACL change.
3. Verifies owner-equivalent authority (superuser or direct table owner) — NO-GO otherwise, before any REVOKE.
4. `LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE` — protects against DDL/DML during ACL modification. **Blocks all concurrent access**; write freeze remains procedural (see §0.1).
5. Re-verifies table OID/owner after lock (no silent re-grant under a replaced object).
6. Executes REVOKE loops (column-level first, then table-level) with `RESTRICT`; any failure raises a precise diagnostic (sqlerrcode, grantee, grantor, privilege, level, offending ACL rows) and aborts the transaction.
7. **Post-REVOKE residual ACL check**: asserts `relacl` and every `attacl` are empty before the GRANT phase. If any entry survives (for any grantee, any privilege, any grantor), restore is aborted with rollback before any GRANT. This guarantees no unexpected foreign-grantor grants survive.
8. Executes GRANT loops from the snapshot (table-level, then column-level) with `PUBLIC` as keyword, privilege allow-list, `%I` for identifiers.
9. Verifies the **normalized effective privilege set**: comparison key is `(scope, grantee, privilege_type)` with `bool_or(is_grantable)` as the effective grant-option flag; the comparison is grantor-blind, so an equivalent effective set is accepted regardless of how PostgreSQL distributed ACL rows between grantors.
10. Runs the symmetric table+column grantor audit (missing + extra, including `is_grantable`) as a NOTICE only — grantor identity is NOT restored.
11. Marks the snapshot `CONSUMED` and drops the two backup tables only after successful verification; then `COMMIT`.

**Step 2. Metadata & backup tables (create/verify):**
- `v9001_table_privileges_backup`, `v9001_column_privileges_backup`, `v9001_privilege_snapshot_meta` are created if missing, or verified for structure, PK, owner, and ACL compatibility.
- If tables exist, structure (column count, PK), owner, and ACL write access are verified. Any mismatch → NO-GO.

**Step 3. Existing snapshot check (overwrite protection):**
If a `VALID` snapshot for V9001 already exists in `v9001_privilege_snapshot_meta`, the script aborts with NO-GO. Overwrite requires explicit DBA action (e.g., manual DELETE of old snapshot).

**Step 4. ACL capture (staging):**
Table-level and column-level ACLs captured via `aclexplode` into temp staging tables. Staging counts verified against catalogs.
**Important:** `aclexplode()` returns only explicitly granted ACL entries. It does NOT include implicit privileges held by the table owner. Owner's inherent rights are NOT captured and NOT restored.

**Step 5. Privilege type validation (MAINTAIN gated by server version):**
Captured privileges verified against allow-list:
- Table-level: SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER; + MAINTAIN if server_version_num ≥ 170000.
- Column-level: SELECT, INSERT, UPDATE, REFERENCES.
MAINTAIN on PG < 17 → NO-GO. Unknown privilege → NO-GO.

**Step 7. Atomic swap & metadata (single transaction):**
Staging → backup tables (DELETE + INSERT), metadata upsert with status=VALID. All in one transaction.

**Step 8. COMMIT.**

**Step 9. CSV export (optional, post-COMMIT, client-side):**
`\copy` from psql client (NOT server-side COPY). Requires DBA decision [ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ DBA]. Not part of transaction.

```bash
# 1. Capture (BEFORE write freeze, one transaction)
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f save_privileges_v9001.sql

# 2. Verify status/counts
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -c "SELECT status, snapshot_id, captured_at, server_version_num, maintain_supported FROM app_data.v9001_privilege_snapshot_meta WHERE migration_version='9001'; SELECT COUNT(*) FROM app_data.v9001_table_privileges_backup; SELECT COUNT(*) FROM app_data.v9001_column_privileges_backup;"
```
Status must be `VALID`; zero counts are VALID (no explicit GRANTs).

```bash
# 3. Restore (AFTER post-flight passes, ONE transaction: all REVOKE → all GRANT → verification → COMMIT)
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f restore_privileges_v9001.sql
```

> ⚠️ **PUBLIC** is captured via `grantee = 0` → literal `'PUBLIC'`; restored with `TO PUBLIC` (keyword, not quoted identifier).
> ⚠️ **Grantor** is part of the PK and preserved in snapshot/CSV, but plain `GRANT` cannot re-assign it. See §0.6.
> ⚠️ **Snapshot freshness/compatibility** enforced: restore rejects snapshots older than 4 hours, status ≠ `VALID`, snapshot version outside 14–18, snapshot newer than current server, without version metadata, or recorded on incompatible server version.
> ⚠️ **CSV export is client-side `\copy` (not server-side COPY).** Run after COMMIT from psql client. Server-side `COPY TO '/tmp/...'` removed from transaction; requires server filesystem access and may fail. DBA must decide if CSV export is needed [ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ DBA].
> ⚠️ **Advisory lock** serializes concurrent runs. `pg_advisory_xact_lock` released at COMMIT/ROLLBACK.

#### 0.2.3 CSV audit export (optional, client-side, post-COMMIT)

The CSV export is **client-side** `\copy` from the psql client, executed **after** `COMMIT` of `save_privileges_v9001.sql`. It is not part of the capture transaction. Server-side `COPY TO '/tmp/...'` was removed from the transaction because it requires server filesystem access and may fail. DBA decides whether the export is needed [ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ DBA].

Commands (from `save_privileges_v9001.sql`, lines 1147–1148):

```bash
\copy (SELECT grantee, grantee_name, privilege_type, grantor, is_grantable FROM app_data.v9001_table_privileges_backup ORDER BY grantee, privilege_type, grantor) TO '/tmp/v9001_table_privileges.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT grantee, grantee_name, table_name, column_name, privilege_type, grantor, is_grantable FROM app_data.v9001_column_privileges_backup ORDER BY grantee, table_name, column_name, privilege_type, grantor) TO '/tmp/v9001_column_privileges.csv' WITH (FORMAT csv, HEADER true)
```

The export includes the grantor column (part of the backup PK) for audit; it does not affect the Restore behavior, which is grantor-blind for the effective privilege set.

### 0.3 Environment Variables
Set these **once** at shell start:

```bash
export PGHOST="<db-host>"
export PGPORT="5432"
export PGDATABASE="<db-name>"
export PGUSER="<migration-user>"
export PGPASSWORD="<password-from-vault>"

# Flyway-specific (JDBC URL)
export FLYWAY_URL="jdbc:postgresql://${PGHOST}:${PGPORT}/${PGDATABASE}"
export FLYWAY_USER="${PGUSER}"
export FLYWAY_PASSWORD="${PGPASSWORD}"
export FLYWAY_SCHEMAS="app_data"
export FLYWAY_LOCATIONS="filesystem:/path/to/migrations"
```

> ✅ **Separate variables for psql (`PG*`) and Flyway (`FLYWAY_*`)**.  
> Never use JDBC URL with `psql`.  
> **Never write `flyway.password` to a config file** — use `FLYWAY_PASSWORD` env var only.

### 0.4 Required Tools
- `psql` (PostgreSQL client) ≥ 14
- `flyway` CLI ≥ 9.0

### 0.5 PostgreSQL Compatibility Matrix (MAINTAIN)
| Server major | `server_version_num` | Status | `MAINTAIN` |
|--------------|----------------------|--------|------------|
| 14 | 140000–149999 | Supported | No |
| 15 | 150000–159999 | Supported | No |
| 16 | 160000–169999 | Supported | No |
| 17 | 170000–179999 | Supported | Yes (table-level only) |
| 18 | 180000–189999 | Supported | Yes (table-level only) |
| 19+ | ≥190000 | **Blocked** | N/A |

**Cross-version policy (no silent privilege loss):**
- Snapshot from PG17+ restored on PG16 → **NO-GO**
- Snapshot from PG16 restored on PG17+ **with current MAINTAIN** → **NO-GO**
- Snapshot from PG16 restored on PG17+ **no current MAINTAIN** → allowed
- Same-major restore → standard path

### 0.6 Grantor Semantics — Explicit Limitation
PostgreSQL does **not** allow an arbitrary original grantor to be re-assigned by a plain `GRANT`.
For **object privileges**, `GRANTED BY` must name the current user in PostgreSQL 14–18; it cannot be used to restore another grantor's entry.
Therefore the procedure separates:
1. **Effective privileges restored:** `(grantee, privilege_type, WITH GRANT OPTION)` at table and column level — verified against the snapshot.
2. **Original grantor preserved for audit:** stored in backup tables (part of PK) and CSV export.
> ⚠️ **Do not claim full ACL identity restoration when grantor differs.** State: "эффективный набор привилегий восстановлен; исходный grantor сохранён только для аудита".

### 0.7 Multi-Grantor Cleanup — Owner Authority Requirement
When multiple grantors have granted the same privilege to the same grantee, clearing the ACL requires **owner-equivalent authority**:

- **Superuser** — acts as object owner
- **Direct table owner** — inherent grant options on all ACL entries
- **Member of the owner role** — allowed **only after the DBA manually executes `SET ROLE <owner>` before launching the script**; the check is performed against the effective `current_user` (superuser or direct table owner). The script itself does not execute `SET ROLE` (Restore §1: `rolsuper` / `v_current_user_oid = v_table_owner`); a plain membership without an effective `SET ROLE` is insufficient and results in NO-GO before any ACL change.

The script requires owner-equivalent authority (superuser or direct table owner) for **all** ACL operations, not only multi-grantor cases — a regular role without owner authority cannot guarantee a full REVOKE/GRANT cycle. If the session lacks this authority, it issues **NO-GO before the first REVOKE**, leaving ACLs untouched.
Under owner/superuser authority, a plain `REVOKE <priv> ON table FROM <grantee> RESTRICT` (without `GRANTED BY`) clears **all** recorded grantors' entries for that grantee/privilege — the owner's inherent grant options apply to every ACL entry on the object. `GRANTED BY` is **never** used by the script.
After the REVOKE phase, the script runs a **residual ACL check** that asserts `relacl` and every `attacl` are empty before the GRANT phase. If any entry survives, restore is aborted with rollback (no GRANT, no metadata change, no backup cleanup). This closes the gap where a successful REVOKE loop would not by itself prove full cleanup.
**Column-level syntax:** `REVOKE <priv> (<col>) ON app_data.invitations FROM <role> RESTRICT;` and `GRANT <priv> (<col>) ON app_data.invitations TO <role>;`
`CASCADE` is never used; dependent grants that cannot be cleared are reported as NO-GO with the offending ACL rows.

**Important:** Being a member of an owning role does NOT automatically grant the ability to clear another grantor's entries. Each grantor's entries can only be revoked by that grantor or by a superuser/table owner acting as owner. Multiple grantors with independent entries require superuser or direct owner authority.

---

## 1. BASELINE CAPTURE (Separate Controlled Step — Comment 1.5)

**Pre-flight does NOT create infrastructure.** The `migration_rollback_state` table must exist BEFORE running Pre-flight.

```bash
# Run ONCE before first Pre-flight for V9001
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f create_migration_rollback_state.sql
```

This creates `app_data.migration_rollback_state` with restricted access (SELECT/INSERT only for migration user, no UPDATE/DELETE).

**Also create the verification artifact table (one-time, before first rollback):**

```bash
# Run ONCE before first rollback for V9001
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f create_rollback_verify_artifact.sql
```

This creates `app_data.rollback_verify_artifact` with restricted access (SELECT/INSERT only for migration user, no UPDATE/DELETE). The table is populated atomically by `rollback_v9001.sql` inside the rollback transaction using the sequence: **`SELECT ... FOR UPDATE`** on `migration_rollback_state` (single row) → values loaded into **PL/pgSQL variables** → **`INSERT ... VALUES (...)`** into `rollback_verify_artifact`. The original `captured_at` from the pre-flight baseline is preserved **without re-creating the timestamp**. The column `artifact_created_by` records the rollback executor (NOT the pre-flight capture executor, which is not stored in `migration_rollback_state`).

---

## 2. PRE-FLIGHT CHECKS

### 2.1 Pre-flight Script: `preflight_v9001.sql`
Run **before** migration:

```bash
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f preflight_v9001.sql
```

**Expected exit code:** `0` (GO)  
**Non-zero exit code:** NO-GO — **do not proceed**; investigate and resolve.

### 2.2 Pre-flight Verification Scope
- Flyway history table `app_data.flyway_schema_history` exists
- **State A**: V9001 not in history at all (no row)
- **State B**: V9001 with `success = false` → requires `flyway repair`
- **State C**: V9001 with `success = true` → already applied, abort
- No `NULL` in `token_hash` or `hash_key_id`
- `hash_key_id > 0` for all rows
- `app_data.invitations` exists with columns `token_hash` (text/varchar) and `hash_key_id` (integer)
- **Type compatibility**: `invitations.hash_key_id` type matches `hash_key_registry.key_id` type
- `app_data.hash_key_registry` table exists with:
  - `key_id` column present with `NOT NULL`
  - `key_id` is PRIMARY KEY **or** single-column UNIQUE (verified via `pg_constraint`)
- All `hash_key_id` values in `app_data.invitations` exist in `app_data.hash_key_registry.key_id`
- No duplicate `token_hash`
- All `token_hash` match `^[a-f0-9]{64}$`
- Target index `uk_invitations_token_hash` does not exist in `app_data`
- **CAPTURES PROVENANCE (OID + baseline)**: index existence, CHECK constraint existence/definition, NOT NULL state, column existence → saved to `app_data.migration_rollback_state`; OID/owner/comment markers recorded by V9001 migration in `app_data.schoolpoint_migration_provenance`
  - Pre-flight: `ON CONFLICT DO NOTHING` — **never overwrites baseline** (ROW_COUNT = 0 → NO-GO)
  - Migration V9001: creates `app_data.schoolpoint_migration_provenance`, records OID/owner/comment for each created object
  - Fails if baseline already exists → requires manual resolution

> **Note:** `hash_key_registry` is the source of truth per Task 2.3. This check is only valid after Task 2.3 acceptance.

---

## 3. MIGRATION EXECUTION

### 3.1 Capture Privileges (BEFORE Write Freeze)
```bash
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f save_privileges_v9001.sql
```
**Exit code:** `0` = snapshot committed with status `VALID`.  
**Non-zero:** NO-GO — do not proceed. Previous valid snapshot preserved by transaction rollback.

### 3.2 Prepare Flyway Config (Temporary, Secure, Auto-Cleanup)
```bash
TEMP_CONF=$(mktemp /tmp/flyway_v9001.XXXXXX.conf)
trap 'rm -f "${TEMP_CONF}"' EXIT
chmod 600 "${TEMP_CONF}"

cat <<EOF > "${TEMP_CONF}"
flyway.url=${FLYWAY_URL}
flyway.user=${FLYWAY_USER}
flyway.schemas=${FLYWAY_SCHEMAS}
flyway.locations=${FLYWAY_LOCATIONS}
flyway.table=flyway_schema_history
flyway.target=9001
EOF
```

### 3.3 Mandatory Write Freeze (Heuristic Verification)
Execute AFTER privilege capture, BEFORE migration. **DBA must confirm external procedural stop first.**

### 3.4 Check Pending Migrations BEFORE Running (Flyway CLI Level)
```bash
flyway -configFiles="${TEMP_CONF}" info
```
**Review output manually:** Confirm **only V9001** is in "Pending" state. If any other migration shows "Pending", **ABORT**.

### 3.5 Run Migration
```bash
flyway -configFiles="${TEMP_CONF}" migrate
```

**Exit code:** `0` = success. Non-zero = **FAILED** — go to Section 5 (Rollback).

### 3.6 Verify Only V9001 Was Applied
```bash
flyway -configFiles="${TEMP_CONF}" info
```
Confirm: V9001 shows `Success`; no other migrations changed state; `installed_rank` for V9001 is highest.

---

## 4. POST-FLIGHT CHECKS

### 4.1 Post-flight Script: `postflight_v9001.sql`
Run **after** successful migration:

```bash
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f postflight_v9001.sql
```

**Exit code 0** = migration fully verified.  
**Non-zero** = **investigate immediately** — do not start application.

### 4.2 Post-flight Verification Scope
- Columns `token_hash` and `hash_key_id` exist in `app_data.invitations` (not dropped, `attnum > 0`)
- Both columns have `attnotnull = true` (NOT NULL attribute)
- Index `uk_invitations_token_hash`:
  - Exists in `app_data` schema
  - Is valid (`indisvalid = true`)
  - **Is ready (`indisready = true`)**
  - Is unique (`indisunique = true`)
  - Is non-partial (`indpred IS NULL`)
  - Has no expressions (`indnatts = indnkeyatts = 1`)
  - Is on exactly one column: `token_hash`
  - **Belongs to `app_data.invitations` (`indrelid = 'app_data.invitations'::regclass`)**
- Constraint `chk_invitations_token_hash_format`:
  - Exists in `pg_constraint` for `app_data.invitations`
  - Validated (`convalidated = true`)
  - **Exact definition match**: `CHECK (token_hash ~ '^[a-f0-9]{64}$'::text)` (normalized)

> **Note:** `hash_key_id > 0` CHECK constraint was removed from V9001 per review (validated in Pre-flight only).

---

## 5. ROLLBACK PROCEDURES

### 5.1 Determine Current State — CLEAR STATE DEFINITIONS (Comment 1.5)

```bash
flyway -configFiles="${TEMP_CONF}" info
```

**Three distinct, mutually exclusive states:**

| State | Flyway History Condition | Action |
|-------|---------------------------|--------|
| **A. Not applied** | **No V9001 row** in `flyway_schema_history` | Nothing to rollback. Investigate why migration failed. |
| **B. Applied, failed** | V9001 row **with `success = false`** | **Run `flyway repair` first** (see 5.2). |
| **C. Applied, success** | V9001 row **with `success = true`** | **Manual rollback required** — see 5.3 |

> ⚠️ State A = no row. State B = row exists with `success = false`. They are mutually exclusive.

### 5.2 State B: Failed Migration (success=false) — flyway repair Procedure (Comment 1.6)

```bash
flyway -configFiles="${TEMP_CONF}" repair
```

**Verify result:**
```sql
SELECT version, success FROM app_data.flyway_schema_history WHERE version = '9001';
```

**If record with `success = false` still persists after repair** — **STOP**. Do NOT manually delete.
- This indicates an unexpected state (should not happen with transactional DDL)
- **Escalate to DBA for investigation** — do not proceed with manual DELETE

> ⚠️ **Manual DELETE of failed record REMOVED from standard Runbook.** Normal path: `repair` cleans failed record automatically. If it doesn't, escalate.

### 5.3 State C: Successful Migration Rollback (Manual DBA Action)

> ⚠️ **Only execute after confirming ALL:**  
> - V9001 was the **last applied migration** (checked via `installed_rank`, no subsequent successful migrations)  
> - Application is **still stopped**  
> - DBA approves rollback  
> - **All V9001 objects verified present with exact structure**  
> - **Provenance confirmed**: objects did NOT exist before V9001 (via `migration_rollback_state`)  
> - **Original NOT NULL state confirmed**: columns were nullable before V9001 (via `migration_rollback_state`)  
> - **OID provenance confirmed**: current OIDs match saved provenance records in `app_data.schoolpoint_migration_provenance`

**Run rollback script:**
```bash
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f rollback_v9001.sql
```

**Script performs (ALL IN SINGLE TRANSACTION WITH LOCK):**
1. **PostgreSQL version guard (executed immediately after `BEGIN;`, before any locks or state changes)**: rejects any server version other than **PostgreSQL 17.6 exactly** (`server_version_num = 170006`). **This check runs before `LOCK TABLE`, before any destructive operation (`DROP`, `ALTER`, `DELETE`), and before any rollback state mutation.** All other PostgreSQL versions — including 17.0–17.5, 17.7+, and the full 14–18 range supported by Privilege Save/Restore — are **not supported** by `rollback_v9001.sql` and will cause immediate abort.
2. **Lock** `app_data.invitations` in `ACCESS EXCLUSIVE MODE` to prevent object replacement between checks and DROP.
3. State C verification (single success record, no subsequent migrations).
4. Full provenance verification against `app_data.migration_rollback_state` baseline:
   - Index `uk_invitations_token_hash` did NOT exist before V9001
   - Constraint `chk_invitations_token_hash_format` did NOT exist before V9001
   - Columns `token_hash` and `hash_key_id` existed before V9001 (V9001 only adds constraints to existing columns)
   - Both columns were nullable before V9001 (baseline fields `token_hash_not_null_before = false` and `hash_key_id_not_null_before = false`)
5. **OID provenance verification** against `app_data.schoolpoint_migration_provenance`:
   - Index `uk_invitations_token_hash` OID/owner/indrelid match saved provenance
   - Constraint `chk_invitations_token_hash_format` OID/owner (table owner) match saved provenance
   - Table `invitations` OID/owner match saved provenance for NOT NULL columns
   - Column `token_hash` attnum matches saved provenance
   - Column `hash_key_id` attnum matches saved provenance
6. **Baseline verification**: index/constraint did NOT exist before, columns were nullable.
7. **Execute DROP in same transaction** (LOCK held):
   - `DROP INDEX app_data.uk_invitations_token_hash;`
   - `ALTER TABLE app_data.invitations DROP CONSTRAINT chk_invitations_token_hash_format;`
   - `ALTER COLUMN hash_key_id DROP NOT NULL;`
   - `ALTER COLUMN token_hash DROP NOT NULL;`
8. **Baseline handoff (artifact population)**: After successful DROP operations, the script performs the handoff in the **same transaction**: baseline values are read once via **`SELECT ... FOR UPDATE`** on `migration_rollback_state`, stored in **PL/pgSQL variables**, then inserted via **`INSERT ... VALUES (...)`** into `rollback_verify_artifact` (preserving the original `captured_at` from pre-flight without re-creating the timestamp), with `rollback_outcome='SUCCESS'`, `rollback_script_version='9001'`, and `rollback_transaction_started_at` = transaction start time (PostgreSQL `now()` returns transaction start, not COMMIT time). **`ROW_COUNT = 1` is verified** after the INSERT.
9. Clean `migration_rollback_state` and `schoolpoint_migration_provenance` (verify ROW_COUNT).
10. **COMMIT** (Flyway history record remains — separate DBA confirmation).

**Script ends with COMMIT (not ROLLBACK).** All checks + DROP + handoff execute in ONE transaction with LOCK.

> ⚠️ **Columns are NOT dropped** — V9001 only adds constraints to existing columns.  
> ⚠️ **Flyway history record NOT removed automatically** — requires separate DBA confirmation.  
> ⚠️ **OID/attnum provenance is MANDATORY** — DROP without OID/attnum match is prohibited.  
> ⚠️ **LOCK + CHECK + DROP + HANDOFF in ONE transaction** — no window for object replacement; artifact row becomes visible only after COMMIT.  
> ⚠️ **`rollback_transaction_started_at` is transaction start time, not COMMIT time.** PostgreSQL `now()` returns the start of the current transaction. The fact that the artifact row is visible to the verifier after COMMIT is what proves a successful handoff — not the timestamp value itself.
> 
> ⚠️ **PostgreSQL version compatibility — explicit separation:**
> - **Privilege Save/Restore (`save_privileges_v9001.sql`, `restore_privileges_v9001.sql`)**: supported on PostgreSQL **14–18** (`server_version_num` 140000–189999), with `MAINTAIN` gated to PG17+ — see §0.5 Compatibility Matrix.
> - **Rollback (`rollback_v9001.sql`)**: supports **exclusively PostgreSQL 17.6** (`server_version_num = 170006`). All other versions — including PostgreSQL 17.0–17.5, 17.7+, and the broader 14–18 range — are **rejected by the version guard** immediately after `BEGIN;`, before any lock acquisition or state change. Do NOT assume Rollback compatibility extends to the full PG 14–18 range.

---

### 5.4 Lock Ordering and Deadlock Analysis

**Lock acquisition order in `rollback_v9001.sql`:**
1. `LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE` (line 15)
2. `LOCK TABLE app_data.flyway_schema_history IN ACCESS EXCLUSIVE MODE` (line 18)
3. `SELECT ... FOR UPDATE` on `migration_rollback_state` row (line 136)
4. `SELECT ... FOR UPDATE` on `schoolpoint_migration_provenance` rows (lines 174, 190, 204, 219)

**Lock acquisition order in Flyway migration execution:**
Flyway acquires locks on `flyway_schema_history` first (to record migration state), then applies DDL on target tables. The exact internal ordering is determined by Flyway CLI >= 9.0 and PostgreSQL's own lock manager.

**Deadlock risk:**
- A concurrent Flyway process attempting to apply V9002 (or any subsequent migration) would need `ACCESS EXCLUSIVE` on `app_data.flyway_schema_history` and potentially on `app_data.invitations` if the migration touches it.
- Rollback holds `ACCESS EXCLUSIVE` on both tables from the start of the transaction.
- If Flyway holds a lock on `flyway_schema_history` and waits for `invitations`, while rollback holds `invitations` and waits for `flyway_schema_history`, a deadlock is possible.

**Operational requirement (MANDATORY):**
- Flyway and all migration processes MUST be stopped before executing `rollback_v9001.sql`.
- Application instances writing to `app_data.invitations` MUST be stopped.
- The Runbook's prerequisite "Application is still stopped" is not optional — it is required to prevent deadlock and concurrent modification.
- PostgreSQL's deadlock detector will abort one of the transactions, but this cannot be relied upon as a safety mechanism.

**Technical protection vs operational precondition:**
- SQL provides `ACCESS EXCLUSIVE` locks and `FOR UPDATE` row locks to prevent concurrent modification during the rollback transaction.
- SQL alone cannot prevent deadlock if Flyway is running concurrently — this is an operational precondition enforced by the DBA, not a technical guarantee of the script.

**Post-rollback verification:**
- Run `postrollback_verify_v9001.sql` after rollback to confirm the restored state matches the baseline.

### 5.5 Verification Artifact — Roles, Access, and Lifecycle

| Question | Answer |
|----------|--------|
| Who creates `rollback_verify_artifact` table? | DBA, one-time, via `create_rollback_verify_artifact.sql` (Section 1). Таблица создаётся от имени роли DBA, которая становится её владельцем. |
| Who populates the artifact? | `rollback_v9001.sql`, automatically, inside the rollback transaction (step 8 above). Runs as `migration_user`, which has `INSERT` on the table. |
| Which role runs `rollback_v9001.sql`? | `migration_user` (superuser or table owner equivalent). Requires `INSERT` on `rollback_verify_artifact` and `SELECT` on `migration_rollback_state`. |
| Which role runs `postrollback_verify_v9001.sql`? | `migration_user` (or any role with `SELECT` on `rollback_verify_artifact`). Requires `SELECT` on `rollback_verify_artifact`, `migration_rollback_state`, `schoolpoint_migration_provenance`, and catalog tables. |
| Who can delete the artifact? | DBA only, **after** successful verification via `postrollback_verify_v9001.sql`. |
| Why can't the artifact be deleted before verification? | The verifier reads baseline values exclusively from this artifact. Deleting it prematurely removes the only source of truth for post-rollback state comparison. |
| Are `UPDATE`/`DELETE` granted on the artifact? | No. `migration_user` has only `SELECT` and `INSERT`. No `UPDATE` or `DELETE` is granted. |
| Can the artifact be overwritten? | No. `migration_version` is the PRIMARY KEY, and `rollback_v9001.sql` uses plain `INSERT ... VALUES` (no `ON CONFLICT DO UPDATE`). If a row for `'9001'` already exists, the INSERT fails and the transaction rolls back. |
| Table owner vs migration_user | Владелец таблицы — роль DBA (создаёт таблицу через `create_rollback_verify_artifact.sql`). `migration_user` получает только `SELECT, INSERT` через GRANT. Владелец таблицы сохраняет все права независимо от ACL; отсутствие GRANT на UPDATE/DELETE для migration_user ограничивает только эту роль, не владельца. |
| What does `artifact_created_by` mean? | The role that executed `rollback_v9001.sql` and populated this artifact row. It is NOT the pre-flight baseline capture executor, because `migration_rollback_state` does not store a `captured_by` column. |

**Manual artifact cleanup (after successful verification):**

```bash
# Run only after postrollback_verify_v9001.sql exits 0
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -c "DELETE FROM app_data.rollback_verify_artifact WHERE migration_version = '9001';"
```

This is a manual DBA action outside any rollback transaction. The artifact is not automatically deleted by `rollback_v9001.sql` or `postrollback_verify_v9001.sql`.

---

## 6. POST-MIGRATION CLEANUP

### 6.1 Restore Write Permissions — Effective Privilege Set
```bash
psql -v ON_ERROR_STOP=1 -X -q -d "${PGDATABASE}" -f restore_privileges_v9001.sql
```
**Exit code:** `0` = verification passed and `COMMIT` completed.  
**Non-zero:** **CRITICAL / NO-GO** — rollback performed, snapshot preserved. Do NOT resume application.

### 6.2 Remove Temporary Config (Auto-cleaned via trap, but verify)
```bash
ls -la "${TEMP_CONF}" 2>/dev/null && echo "WARNING: Temp config still exists!" || echo "Temp config cleaned up."
```

### 6.3 Clear Environment Variables
```bash
unset PGPASSWORD FLYWAY_PASSWORD
```

### 6.4 Resume Application
Only after:
- ✅ Post-flight passes
- ✅ Privilege restoration passes (exit code 0 + verification notice)
- ✅ Rollback procedure tested (in staging)
- ✅ Team Lead / DBA sign-off

---

## 7. CHECKLIST SUMMARY

| Phase | Command | Exit Code | Verified By |
|-------|---------|-----------|-------------|
| Create rollback state table | `psql ... -f create_migration_rollback_state.sql` | 0 | DBA |
| Capture privileges | `psql ... -f save_privileges_v9001.sql` | 0 | DBA |
| Verify snapshot | `psql ... SELECT status, COUNT(*) ...` | 0 | DBA |
| External write freeze + heuristic check | Procedural stop + `pg_stat_activity` + `pg_locks` | 0 | DBA |
| Pre-flight | `psql ... -f preflight_v9001.sql` | 0 | DBA |
| Flyway Info (verify only V9001 pending) | `flyway ... info` | 0 | DBA |
| Migration | `flyway ... migrate` | 0 | DBA |
| Flyway Info (verify only V9001 applied) | `flyway ... info` | 0 | DBA |
| Post-flight | `psql ... -f postflight_v9001.sql` | 0 | DBA |
| Restore privileges | `psql ... -f restore_privileges_v9001.sql` | 0 | DBA |
| Rollback (if needed) | `psql ... -f rollback_v9001.sql` (LOCK+CHECK+DROP+artifact handoff+COMMIT, `ROW_COUNT = 1`) | 0 | DBA |
| Cleanup | Verify temp config removed | 0 | Operator |

---

## 8. KEY CORRECTIONS FROM REVIEW (v4.1 Revision 4)

| Comment | Type | Fix Applied |
|---------|------|-------------|
| 1.1 Write Freeze | Blocker | Heuristic SQL checks explicitly labeled; **external procedural stop mandatory**; superuser/owner bypass documented |
| 1.2 Privilege Save/Restore | Blocker | **Effective privilege set** via `aclexplode`; version-gated MAINTAIN (PG14-18 supported, 19+ blocked); cross-version NO-GO; owner-equivalent pre-check for multi-grantor; plain REVOKE under owner authority; normalized grantor-blind effective-privilege comparison by (scope, grantee, privilege_type), with bool_or(is_grantable); symmetric table+column grantor audit |
| 1.3 Rollback Provenance | Blocker | **Baseline capture in Pre-flight** (read-only); `migration_rollback_state` table created by separate step; `ON CONFLICT DO NOTHING` prevents overwrite; Rollback compares current vs baseline |
| 1.4 Conditional NOT NULL | Blocker | Pre-flight saves `attnotnull`; Rollback **only drops NOT NULL if `was_nullable = true`**; columns NOT dropped (V9001 doesn't create them) |
| 1.5 State A/B/C | Blocker | **Mutually exclusive**: State A = no row; State B = row with `success=false`; State C = row with `success=true` |
| 1.6 Manual DELETE | Blocker | **Removed from Runbook**; if `repair` fails → escalate to DBA |
| 2.1 hash_key_registry | Major | Type compatibility check; PK/single-col UNIQUE via `pg_constraint` |
| 2.2 Post-flight Precision | Major | `indisready`, `attisdropped`, `attnum>0`, **exact CHECK definition match** (normalized) |
| 2.3 Rollback Syntax | Major | `RAISE NOTICE` inside `DO $$ ... END $$` blocks; the script ends with an explicit `COMMIT;` that commits the whole transaction (checks + DROPs) |
| 2.4 Schema | Major | All SQL files + Runbook use `app_data` exclusively, fully qualified |
| Rev4 2.1 | Blocker | Version gate corrected to 140000–189999 in all files |
| Rev4 2.2 | Blocker | Role authority check: superuser / direct table owner / member of owner role only after manual `SET ROLE` before launch (effective `current_user` is verified; the script does not call `SET ROLE`) |
| Rev4 2.3 | Blocker | Multi-grantor REVOKE: plain REVOKE under owner authority; `GRANTED BY CURRENT_USER` removed from REVOKE |
| Rev4 2.4 | Blocker | All `RAISE` placeholders verified against arguments |
| Rev4 2.5 | Blocker | Grantor audit: symmetric (missing + extra) for table and column, includes `is_grantable` |
| Rev4 2.6 | Blocker | Dependent grant-option chains are detected through `REVOKE ... RESTRICT`: the error is caught, a diagnostic (privilege, grantee, grantor, sqlerrcode) is raised and the transaction rolls back. After REVOKE, the post-REVOKE residual ACL check (§4b) asserts no entries remain; leftovers → NO-GO before GRANT. `CASCADE` is not used. There is no pre-REVOKE dependency query. |
| Rev4 2.7 | Blocker | REVOKE order: column-level first, then table-level; avoids double-revoke |
| Rev5 1 | Blocker | Save SQL §3: removed double `aclexplode`; single `CROSS JOIN LATERAL aclexplode(att.attacl)` directly on pg_attribute |
| Rev5 2 | Blocker | Restore §1: removed `current_user_id()` (non-builtin); use `current_user` name + `pg_roles.oid` lookup |
| Rev5 3 | Blocker | SET ROLE: script does NOT execute SET ROLE; requires superuser/direct owner; member-of-owner path requires manual DBA `SET ROLE` before running |
| Rev5 4 | Blocker | Column-level GRANT/REVOKE: corrected to `GRANT <priv> (<col>) ON schema.table TO <role>` / `REVOKE <priv> (<col>) ON schema.table FROM <role> RESTRICT` syntax; column list after privilege type before ON; PUBLIC as keyword |
| Rev5 5 | Blocker | Privilege type: allow-list validation before substitution; no `%I` for privilege keywords |
| Rev5 6 | Blocker | All `CROSS JOIN LATERAL` placed in FROM clause before WHERE in Save §3 and Restore §1/§3/§7/§8 |
| Rev5 7 | Blocker | PUBLIC handled explicitly in all REVOKE/GRANT loops as keyword, not quoted identifier |
| Rev5 8 | Blocker | Snapshot version: explicit range check (14–18), compatibility vs current server, maintain_supported consistency |
| Rev5 9 | Blocker | Target object identity: table existence, relkind='r', owner non-null verified in both Save §0.5 and Restore §0.5 |
| Rev5 10 | Blocker | Column-level dependent grant-option chains: detected via column-level `REVOKE ... RESTRICT` error (diagnostic names privilege, column, grantee, grantor, sqlerrcode); residual check (§4b) covers column ACLs; no `CASCADE` |
| Rev5 11 | Blocker | Multi-grantor: no assumption owner clears all grantors; requires superuser/direct owner authority |
| Rev5 12 | Blocker | Table/column REVOKE order: column-first, then table; documented per PostgreSQL semantics |
| Rev5 13 | Blocker | Save SQL §5: existing VALID snapshot protection — NO-GO if status='VALID' already present |
| Rev5 14 | Blocker | Runbook/Scenario sync: all descriptions match actual SQL behavior; no unsupported claims |
| Rev5 15 | Blocker | Server-side COPY documented: PostgreSQL server writes to /tmp, not DBA client — [ИСТОРИЧЕСКАЯ ЗАПИСЬ: заменено клиентским \copy, см. §0.2.3] |
| Rev5 16 | Blocker | Snapshot overwrite protection: VALID snapshot detected → NO-GO before any write |
| Rev6 1 | Blocker | Restore: `LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE` before ACL changes; re-verify OID/owner after lock |
| Rev6 2 | Blocker | Restore: removed false "Full ACL identity restored" claim; replaced with "No grantor differences recorded (audit only)" |
| Rev6 3 | Blocker | Rollback: standalone `RAISE NOTICE` moved into `DO $$ ... END $$` block |
| Rev6 4 | Blocker | Restore: added column existence check for token_hash and hash_key_id before ACL changes |
| Rev6 5 | Blocker | Save: header explicitly documents aclexplode() returns explicit ACL entries only, not owner's implicit rights |

---

## 9. FILES REFERENCE

| File | Purpose |
|------|---------|
| `V9001__constrain_token_hash.sql` | Migration: 2 NOT NULL, 1 CHECK (format), UNIQUE index, **provenance table (create/validate), mandatory OID/owner/attnum recording for INDEX, CONSTRAINT, 2×COLUMN_NOT_NULL** (all `app_data.`) |
| `create_migration_rollback_state.sql` | **Separate step**: creates `migration_rollback_state` table (restricted access) |
| `create_rollback_verify_artifact.sql` | **Separate step**: creates `rollback_verify_artifact` table (restricted access); populated by `rollback_v9001.sql` inside rollback transaction |
| `preflight_v9001.sql` | Pre-flight: history (State A/B/C), data quality, types, `hash_key_registry` (via `pg_constraint`), **baseline capture (read-only, DO NOTHING on conflict, ROW_COUNT = 0 → NO-GO)** |
| `postflight_v9001.sql` | Post-flight: columns (not dropped), NOT NULL, index (`indisready`, `indrelid`), **exact CHECK definition** |
| `rollback_v9001.sql` | State C rollback: **LOCK + OID/attnum provenance + baseline + artifact handoff (`SELECT ... FOR UPDATE` → variables → `INSERT ... VALUES`) + DROP in ONE transaction**, COMMIT at end; writes `rollback_verify_artifact` (verifying `ROW_COUNT = 1`) before deleting operational baseline |
| `save_privileges_v9001.sql` | Transactional snapshot of ACLs; PG14-18 gate; `MAINTAIN` only on PG17+; grantor-aware PK; **double aclexplode removed; object identity check §0.5; VALID snapshot overwrite protection §5** |
| `restore_privileges_v9001.sql` | Single transaction: **shared advisory lock** (same key as Save SQL), PG14-18 gate + cross-version MAINTAIN NO-GO + snapshot age + maintain_supported consistency, schema/PK/owner/ACL validation of backup/meta tables, **payload validation rejecting `grantee=0 AND is_grantable=true` PUBLIC WITH GRANT OPTION rows in both backup tables**, grantee OID/name consistency, grantor audit NOTICE for missing historical grantors (non-blocking), owner-equivalent authority pre-check (superuser/direct owner; member-of-owner requires manual SET ROLE), **target table LOCK ACCESS EXCLUSIVE + OID/owner re-verify**, column existence check, **REVOKE loops (column-first, then table) with RESTRICT and precise error diagnostics (sqlerrcode, grantee, grantor, privilege, level, offending ACL rows)**, **post-REVOKE residual ACL check asserting relacl/attacl empty before GRANT phase**, GRANT loops from snapshot with privilege allow-list, PUBLIC as keyword, `%I` for identifiers, **normalized grantor-blind effective-privilege verification (key = scope/grantee/privilege; bool_or is_grantable)**, symmetric table+column grantor audit (NOTICE only, no false "Full ACL identity restored" claim), backup cleanup + metadata CONSUMED only after successful verification, COMMIT |
| `rollback_v9001.sql` | State C rollback: **PG 17.6 only guard (server_version_num=170006, immediate after BEGIN)** + LOCK ACCESS EXCLUSIVE + OID/attnum provenance + baseline + artifact handoff (`SELECT ... FOR UPDATE` → variables → `INSERT ... VALUES`, `ROW_COUNT = 1` verified) + DROP in ONE transaction, COMMIT at end; writes `rollback_verify_artifact` before deleting operational baseline |
| `flyway_v9001.XXXXXX.conf` | Temporary Flyway config (auto-deleted via trap, no secrets) |

---

## 10. MIGRATION SQL REFERENCE

```sql
-- V9001__constrain_token_hash.sql
-- Creates/validates provenance table, adds constraints, MANDATORY OID/owner/attnum recording

-- 1. Provenance table (create/validate structure, owner, ACL)
DO $$ ... END $$;  -- create/validate schoolpoint_migration_provenance, check owner/ACL, check migration_user role

-- 2. NOT NULL on columns
ALTER TABLE app_data.invitations
    ALTER COLUMN token_hash SET NOT NULL,
    ALTER COLUMN hash_key_id SET NOT NULL;

-- 3. CHECK constraint on hash format
ALTER TABLE app_data.invitations
    ADD CONSTRAINT chk_invitations_token_hash_format 
        CHECK (token_hash ~ '^[a-f0-9]{64}$');

-- 4. Unique index
CREATE UNIQUE INDEX uk_invitations_token_hash 
ON app_data.invitations (token_hash);

-- 5. MANDATORY Provenance recording (OID, owner, attrelid, attnum) — each with ROW_COUNT=1 check
-- 5.1 CHECK constraint: pg_constraint.oid, owner from conrelid
-- 5.2 INDEX: pg_class.oid, relowner, indrelid
-- 5.3 COLUMN_NOT_NULL token_hash: table OID, owner, attnum
-- 5.4 COLUMN_NOT_NULL hash_key_id: table OID, owner, attnum

-- 6. Comment markers (supplementary, not sufficient for DROP)
COMMENT ON CONSTRAINT ... IS 'schoolpoint:V9001:...';
COMMENT ON INDEX ... IS 'schoolpoint:V9001:...';
```

> **Note:** Uses `SET NOT NULL` (Pre-flight guarantees no NULL). Hash format strictly 64 lowercase hex chars. `hash_key_id > 0` CHECK removed — validated in Pre-flight only. Provenance table with OID/owner/attnum recording is MANDATORY for safe Rollback. Conditional `IF v_oid IS NOT NULL` REMOVED — provenance is mandatory, migration fails if any object not found.

---

## 11. PROVENANCE AND PROTECTION AGAINST DELETING FOREIGN OBJECTS

### 11.1 Strong Provenance Indicators (Used by V9001 and Rollback)
| Indicator | Source | Verified At | Strength |
|-----------|--------|-------------|----------|
| **OID объекта** (`pg_class.oid`, `pg_constraint.oid`) | Записан в `schoolpoint_migration_provenance` при CREATE | Rollback: сравнение текущего OID с сохранённым | **Сильный** — OID меняется при DROP/CREATE с тем же именем |
| **Владелец** (`relowner` таблицы для индекса/констрейнта/колонок) | Записан в `schoolpoint_migration_provenance` при CREATE | Rollback: сравнение текущего владельца с сохранённым | **Сильный** — владение не меняется без явного ALTER |
| **attnum колонки** (`pg_attribute.attnum`) | Записан в `schoolpoint_migration_provenance` при CREATE | Rollback: сравнение текущего attnum с сохранённым | **Сильный** — PostgreSQL не переиспользует attnum после DROP COLUMN [НЕ ПРОВЕРЕНО] |
| **Комментарий-маркер** `COMMENT ON ... IS 'schoolpoint:V9001:<id>'` | Записан в каталоге PostgreSQL при CREATE | Rollback: опциональная проверка (дополнительная гарантия) | **Средний** — может быть подделан, но полезен как additional check |

**Слабые признаки (НЕ используются как основание для DROP):**
- Имя объекта
- Наличие в `information_schema` / `pg_catalog`
- Флаг «существовал до миграции» в baseline (доказывает отсутствие ДО, но не создание V9001)

### 11.2 Rollback Safety Logic
1. **Lock**: `LOCK TABLE app_data.invitations IN ACCESS EXCLUSIVE MODE` — pre-empt object replacement.
2. **Baseline check** (Pre-flight): объект не существовал до V9001 → `migration_rollback_state` флаги `existed_before = false`.
3. **OID provenance check** (Rollback): текущий OID = сохранённый OID → объект создан V9001.
4. **Owner match**: текущий владелец = сохранённый владелец (для констрейнта — владелец таблицы `conrelid`).
5. **attnum match**: текущий `attnum` колонки = сохранённый `attnum`.
6. **Structure match**: индекс/констрейнт имеют ожидаемую структуру.
7. **Baseline match**: объект не существовал до V9001, колонки были nullable.
8. **Only if ALL pass** → DROP выполняется в той же транзакции под LOCK.

**При NO-GO на Rollback (OID mismatch, owner mismatch, attnum mismatch, provenance missing):**
- Скрипт выбрасывает `RAISE EXCEPTION` и транзакция откатывается.
- DBA **не должен** выполнять DROP вручную.
- Требуется ручной разбор: объект мог быть пересоздан, заменён или принадлежать другой миграции.
- Только после разбора и явного решения DBA возможно продолжение.

### 11.3 Provenance Table Lifecycle
- `app_data.schoolpoint_migration_provenance` создаётся/проверяется V9001 (структура, владелец, ACL).
- Записи добавляются в той же транзакции, что и CREATE объектов; `ROW_COUNT = 1` обязательно.
- При Rollback: записи удаляются в той же транзакции после DROP (`ROW_COUNT = 4` проверяется).
- Таблица остаётся для будущих миграций (структура не меняется).

---

## 12. OUTSTANDING PREREQUISITES (Require DBA/Architect)

| Prerequisite | Description | Resolution Required |
|--------------|-------------|---------------------|
| `app_data.hash_key_registry` table | Referenced in pre-flight; must exist with `key_id` PK/single-col UNIQUE + NOT NULL + type match | Task 2.3 must create it. Confirm with architect. |
| Grantor re-assignment | Plain GRANT and `GRANTED BY` cannot restore another grantor on object privileges | DBA must accept grantor as audit-only; no full ACL identity claim. |
| Owner-equivalent session | A user who is a member of the owner role is allowed only after a manual `SET ROLE` to the owner before the script is launched; the check is made against the effective `current_user` (superuser or direct table owner) | DBA must provide a session whose effective user is superuser or the direct table owner; otherwise the restore script issues NO-GO. |
| No dependent grants | REVOKE uses RESTRICT, never CASCADE. The script cannot pre-detect every dependent grant-option chain via SQL; any REVOKE failure is caught with precise diagnostics and the transaction rolls back. The post-REVOKE residual check additionally asserts that no ACL entries remain before the GRANT phase. | DBA must be prepared for a NO-GO if a dependent chain exists; investigate the live ACL and re-run restore in a session that can clear all entries. |
| PUBLIC WITH GRANT OPTION in snapshot | `grantee = 0 AND is_grantable = true` rows are rejected in **both** backup tables during the pre-ACL-change validation (Restore SQL, block 0.6.1 inside the `-- 0.6. Validate snapshot payload` block). PostgreSQL does not allow such grants, so their presence indicates a corrupted or tampered snapshot. | No DBA action needed — the script aborts before any ACL change. |
| Superuser/owner bypass | REVOKE does not block superusers/owners | DBA must confirm no such processes write to `invitations` during maintenance. |
| Flyway baseline state | Runbook assumes clean history; `flyway info` must show only V9001 pending | DBA must verify before execution. |
| Staging validation | Rollback procedure must be tested in staging | DBA/Team Lead sign-off required. |
| External write freeze | Procedural stop of ALL writers | DBA must confirm in writing before migration. |

---

## 14. COMPLIANCE MATRIX (All Review Comments)

| Comment | Type | Status | Evidence |
|---------|------|--------|----------|
| 1.1 Write Freeze connection check | Blocker | ✅ | Heuristic labeled; external procedural stop mandatory; superuser/owner bypass documented |
| 1.2 Effective privilege-set restoration | Blocker | ✅ | Version-gated MAINTAIN (PG17+ only, PG14–18 supported, 19+ blocked); cross-version NO-GO; owner-equivalent pre-check; plain REVOKE under owner authority; normalized grantor-blind effective-privilege comparison by (scope, grantee, privilege_type), with bool_or(is_grantable); symmetric table+column grantor audit; terminology corrected |
| 1.3 Rollback provenance proof | Blocker | ✅ | Baseline capture in Pre-flight (read-only); `migration_rollback_state` by separate step; `ON CONFLICT DO NOTHING`; Rollback compares current vs baseline |
| 1.4 Conditional NOT NULL removal | Blocker | ✅ | Pre-flight saves `attnotnull`; Rollback checks before dropping; columns NOT dropped |
| 1.5 State A/B/C definitions | Blocker | ✅ | Clear mutually exclusive definitions in Runbook Section 5.1 |
| 1.6 Manual DELETE after repair | Blocker | ✅ | Removed from Runbook; escalate to DBA if repair fails |
| 2.1 hash_key_registry uniqueness | Major | ✅ | Verifies via `pg_constraint` (PK or single-col UNIQUE); type compatibility |
| 2.2 Post-flight precision | Major | ✅ | `indisready`, `attisdropped`, `attnum>0`, exact CHECK definition match (normalized) |
| 2.3 Rollback syntax fix | Major | ✅ | `RAISE NOTICE` in DO blocks; explicit `COMMIT;` at the end of the transaction (not a separate ROLLBACK command) |
| 2.4 Schema unification | Major | ✅ | All 8 SQL files + Runbook use `app_data` exclusively, fully qualified |
| Rev4 2.1 Version gate | Blocker | ✅ | 140000–189999 in SQL and docs |
| Rev4 2.2 Role authority | Blocker | ✅ | Restore §1 verifies effective `current_user` (`rolsuper` / direct table owner); member-of-owner path only via manual `SET ROLE` before launch; no `pg_has_role` call in the SQL |
| Rev4 2.3 Multi-grantor REVOKE | Blocker | ✅ | Plain REVOKE under owner authority; `GRANTED BY` removed; semantics documented |
| Rev4 2.4 RAISE placeholders | Blocker | ✅ | All placeholders match argument counts |
| Rev4 2.5 Grantor audit | Blocker | ✅ | Symmetric EXCEPT for missing+extra, table+column, includes is_grantable |
| Rev4 2.6 Dependent grants | Blocker | ✅ | Detection via `REVOKE ... RESTRICT` + error diagnostics + post-REVOKE residual check (§4b); no pre-REVOKE union query; no `CASCADE` |
| Rev4 2.7 REVOKE order | Blocker | ✅ | Column first, then table; documented |
| Rev5 1 | Blocker | ✅ | Save: advisory lock (pg_advisory_xact_lock) for serialization; before metadata access |
| Rev5 2 | Blocker | ✅ | Save: to_regclass + LOCK TABLE ACCESS SHARE before any metadata/table access |
| Rev5 3 | Blocker | ✅ | Save: backup/metadata tables created/verified with to_regclass; structure/PK/owner/ACL checked; no IF NOT EXISTS blind create |
| Rev5 4 | Blocker | ✅ | Save: target table LOCK TABLE ACCESS SHARE before capture; re-read OID/owner after lock |
| Rev5 5 | Blocker | ✅ | Save: server-side COPY removed from transaction; CSV via client-side \copy post-COMMIT, DBA decision |
| Rev5 5 | Blocker | ✅ | Save: MAINTAIN privilege explicitly validated against allow-list gated by server_version_num; PG<17 NO-GO |
| Rev5 6 | Blocker | ✅ | Save: metadata read (SELECT status) only AFTER tables created/verified; no read before CREATE |
| Rev5 6 | Blocker | ✅ | Save: atomic swap with DELETE+INSERT; overwrite protection for VALID snapshot per Runbook |
| Rev5 7 | Blocker | ✅ | Save: advisory lock pg_advisory_xact_lock(hashtext('schoolpoint.v9001.privilege_save_restore')) at start |
| Rev5 8 | Blocker | ✅ | Runbook §0.1: ACCESS SHARE lock protects against DROP/ALTER; DML not blocked (procedural) |
| Rev5 9 | Blocker | ✅ | Runbook §0.2: CSV export is client-side \copy post-COMMIT; optional, DBA decision; server-side COPY removed |
| Rev5 9 | Blocker | ✅ | Runbook §0.2: Advisory lock, target table lock, metadata/backup verify order documented |
| Rev6 1 | Blocker | ✅ | B1: MAINTAIN allowed-list validation per row; PG<17 rejects MAINTAIN; column MAINTAIN never allowed |
| Rev6 2 | Blocker | ✅ | B2: Owner comparison via OID (SELECT oid FROM pg_roles WHERE rolname=current_user) |
| Rev6 3 | Blocker | ✅ | B3: tmp_v9001_identity temp table stores OID/owner pre-lock; post-lock compare; RAISE on mismatch |
| Rev6 4 | Blocker | ✅ | B4: ACL check via has_table_privilege(current_user, table, 'INSERT'); owner check via OID |
| Rev6 5 | Blocker | ✅ | B5: Non-tautological verify via EXCEPT between staging and catalog; catalog rebuilt from has_table_privilege/has_column_privilege |
| Rev6 6 | Blocker | ✅ | B6: Full structure check: columns (name, type, not-null), PK via conkey, owner via OID |
| Rev6 7 | Blocker | ✅ | B7: Role migration_user existence checked before first GRANT |

---

**End of Runbook v4.9 (Revision 11 — Restore SQL synchronization)**  
**Next Task:** 2.6 — Application Code Updates (token hashing in service layer) — **DO NOT START until all prerequisites resolved and PO accepts v4.9**