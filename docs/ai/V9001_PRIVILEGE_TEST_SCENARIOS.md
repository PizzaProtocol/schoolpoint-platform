# V9001 Privilege Save/Restore — Scenario Verification (v4.7 Revision 9)

## Verification basis — IMPORTANT

**All checks below are STATIC ANALYSIS of SQL source, Runbook text and PostgreSQL documentation.**

No SQL was executed, no migration was run, no application/build/test was started.
Every row therefore has `Execution: NOT EXECUTED`. No scenario is claimed as factually passing on a real database.

Documentation basis (external, read-only):
[GRANT 14](https://www.postgresql.org/docs/14/sql-grant.html),
[GRANT 16](https://www.postgresql.org/docs/16/sql-grant.html),
[GRANT 17](https://www.postgresql.org/docs/17/sql-grant.html),
[REVOKE 17](https://www.postgresql.org/docs/17/sql-revoke.html),
[aclexplode()](https://pgpedia.info/a/aclexplode.html),
[pg_has_role](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-INFO-ACCESS).

---

## 1. Original ten scenarios

| # | Scenario | Expected behavior | Static evidence | Execution |
|---|----------|-------------------|-----------------|-----------|
| 1 | PUBLIC has several privileges | `grantee = 'PUBLIC'` from oid 0; `TO PUBLIC` on restore; verified as `PUBLIC` | `CASE WHEN (acl).grantee = 0 THEN 'PUBLIC'` in both scripts | NOT EXECUTED |
| 2 | Regular role, table-level GRANT | Stored with TEXT privilege + grantor; re-granted with `%I`; verified | save/restore INSERT/GRANT loops | NOT EXECUTED |
| 3 | Role, column-level GRANT | One row per column; `GRANT <priv> (<col>)`; verified per (grantee, column, privilege, option) | `pg_attribute.attacl` capture; `tmp_expected_c`/`tmp_actual_c` | NOT EXECUTED |
| 4 | GRANT OPTION present | `is_grantable='YES'`; `WITH GRANT OPTION`; aggregated by `bool_or` | save `CASE ... THEN 'YES'`; restore appends clause | NOT EXECUTED |
| 5 | Privilege granted by another role | Grantor stored in PK and CSV; audit reports difference; not re-assigned | grantor in PK; GRANTOR AUDIT notice; §0.6 | NOT EXECUTED |
| 6 | Several grantors for one privilege | **Supported only with superuser or direct table owner session**; otherwise NO-GO before any ACL change | capability pre-check in §1 of restore; plain REVOKE under owner authority; `pg_has_role(..., 'SET')` only checks membership eligibility, does NOT execute SET ROLE | NOT EXECUTED |
| 7 | No extra GRANTs | Empty snapshot valid; restore passes with zero rows | count checks allow 0 | NOT EXECUTED |
| 8 | Export error | `ON_ERROR_STOP` → rollback → previous snapshot preserved | BEGIN before staging; swap after verification | NOT EXECUTED |
| 9 | Snapshot table missing | Restore raises EXCEPTION before REVOKE; NO-GO | §0 metadata checks | NOT EXECUTED |
| 10 | Partial restore error | REVOKE/GRANT failure caught with precise diagnostic (sqlerrcode, grantee, grantor, privilege, level, offending ACL rows); `RAISE EXCEPTION` propagates; transaction rolls back; metadata and backup tables untouched | `EXCEPTION WHEN OTHERS` blocks in §4 REVOKE loops (column-level and table-level) re-raise via `RAISE EXCEPTION 'RESTRICT REVOKE FAILED...'`; backup cleanup only in §9 after successful verification | NOT EXECUTED |

---

## 2. Revision 2 extra checks

| # | Check | Static evidence | Execution |
|---|-------|-----------------|-----------|
| A | Real `aclexplode()` TEXT values | All filters use TEXT names; only `relkind` char codes remain | NOT EXECUTED |
| B | Several grantors stored / collapsed | PK includes grantor; `bool_or` aggregation; audit notice | NOT EXECUTED |
| C | REVOKE error not downgraded | `EXCEPTION WHEN OTHERS` in §4 REVOKE loops (column-level and table-level) catches failures, forms diagnostic with `SQLERRCODE`/`SQLERRM`/grantee/grantor/privilege/level/offending ACL rows, and re-raises via `RAISE EXCEPTION`. Transaction rolls back. | `grep -n "WHEN OTHERS" restore_privileges_v9001.sql` (lines 921, 997) | NOT EXECUTED |
| D | GRANT error aborts | No error swallowing in GRANT loops | NOT EXECUTED |
| E | Rollback after partial restore | `BEGIN` … `COMMIT`, DROP after verification | NOT EXECUTED |
| F | Normalized effective comparison | §7 uses `(grantee, privilege_type)` with `bool_or(is_grantable)` as the effective grant-option flag; comparison is grantor-blind; missing + extra detected independently at table and column level | NOT EXECUTED |
| G | No error after completion | Final `RAISE NOTICE` inside DO before `COMMIT`; nothing after | NOT EXECUTED |
| R | REVOKE error not downgraded | `EXCEPTION WHEN OTHERS` in §4 REVOKE loops re-raises via `RAISE EXCEPTION` with precise diagnostic; transaction rolls back; metadata/backup untouched | NOT EXECUTED |

---

## 3. Revision 3 new checks

| # | Check | Expected behavior | Static evidence | Execution |
|---|-------|-------------------|-----------------|-----------|
| H | MAINTAIN on PG17+ | Included in table allow-list, CHECK domain, capture count, REVOKE filter, verification | `IF server_version_num >= 170000 THEN INSERT ... 'MAINTAIN'` in both scripts | NOT EXECUTED |
| I | PG14–16 compatibility | MAINTAIN never appears in an executed statement; column list unchanged | literal exists only inside the version guard; staging CHECK is `~ '^[A-Z]+$'` | NOT EXECUTED |
| J | Version gate | Versions <14 or ≥19 rejected before any change; snapshot version >189999, >server, or outside 14–18 rejected; snapshot maintain_supported consistency checked | §0 gates and §0.5 snapshot version checks in both SQL files | NOT EXECUTED |
| P | Cross-version `MAINTAIN` loss | PG16 snapshot on PG17+ with current `MAINTAIN` → NO-GO before ACL change; no silent loss | restore §0 cross-version check | NOT EXECUTED |
| K | Multiple grantors, cleanup | Allowed with superuser/direct table owner; plain REVOKE clears all grantors under owner authority; otherwise NO-GO. Member-of-owner path requires DBA to execute SET ROLE manually before running script | §1 capability pre-check (superuser/direct owner required); §4 REVOKE loop without GRANTED BY | NOT EXECUTED |
| L | GRANTED BY limitation | Never used to name a foreign grantor; `GRANTED BY CURRENT_USER` removed from REVOKE entirely; plain REVOKE used under owner authority | §0.6 + REVOKE loops in §4 | NOT EXECUTED |
| M | Dependent grants | REVOKE RESTRICT fails on dependent grant-option chain; `EXCEPTION WHEN OTHERS` in §4 catches and re-raises with precise diagnostics; transaction rolls back. Post-REVOKE residual check (§4b) additionally asserts no ACL entries remain before GRANT phase. No pre-REVOKE dependency query exists in the SQL. | §4 REVOKE loops (lines 914–918, 988–992) with RESTRICT; §4b residual check (lines 1031–1077); no `CASCADE` anywhere | NOT EXECUTED |
| N | Full grantor audit | Table and column: missing + extra grantor records reported separately, includes is_grantable, audit-only | `v_table_missing_grantor`, `v_table_extra_grantor`, `v_column_missing_grantor`, `v_column_extra_grantor` in §8 | NOT EXECUTED |
| O | Terminology | `EXACT privilege set` / `EXACT RESTORATION` replaced by effective privilege set | Runbook text | NOT EXECUTED (text review) |

---

## 4. Explicit status of the multi-grantor scenario

**Static conclusion:** the multi-grantor case is **conditionally supported**, not universally supported.

- **Supported path:** current session is superuser, or direct owner of `app_data.invitations`. Under owner authority a plain `REVOKE <priv> ... FROM <grantee>` clears all recorded grantors ([REVOKE docs, PostgreSQL 17](https://www.postgresql.org/docs/17/sql-revoke.html)); `GRANTED BY CURRENT_USER` is NOT used (it would only revoke current user's grants).
- **Blocked path:** any other session (including member of owner role without manual `SET ROLE` executed first), unresolved grantor/grantee roles, unsupported privileges, or dependent grants → the script raises NO-GO **before the first REVOKE**, leaving ACLs untouched.
- `GRANTED BY <other role>` for object privileges is **not claimed as supported** in PostgreSQL 14–18.
- Member-of-owner path: `pg_has_role(..., 'SET')` checks membership eligibility only; the script does NOT execute `SET ROLE`. The DBA must execute `SET ROLE` to the owner role manually before running the script if they want to use this path.

This must still be confirmed by actual execution in staging; no runtime claim is made here.

---

## 5. Remaining gaps (require DBA execution)

- Real `aclexplode()` output on the target server version.
- Owner/superuser authority of the migration session.
- Behavior of multi-grantor REVOKE and grant-option chains.
- `psql -v ON_ERROR_STOP=1` exit codes and rollback state on injected failures.
- Suitability of the 4-hour freshness window.
- Dependent grants on *other* objects (outside this table) cannot be detected by the script; DBA must confirm none exist.

**Status:** static review only; no scenario is claimed as executed or passing on a real database.

---

## 6. PostgreSQL `MAINTAIN` acceptance scenarios (PASS/FAIL criteria)

Supported range is **PG14–18** (`server_version_num` 140000–189999); `MAINTAIN` exists only on **PG17+**. All criteria below are **static expectations**; runtime result is `NOT EXECUTED`.

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| M1 | PostgreSQL 14 — save/restore | `MAINTAIN` absent from allow-list; no error; table privileges SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER only | Script exits 0; snapshot has no `MAINTAIN` row; effective set matches | Any `MAINTAIN` row, syntax error, or mismatch | NOT EXECUTED |
| M2 | PostgreSQL 15 — save/restore | Same as M1 | Same as M1 | Same as M1 | NOT EXECUTED |
| M3 | PostgreSQL 16 — save/restore | Same as M1; `maintain_supported = false` in metadata | Same as M1 + metadata flag false | `maintain_supported = true` or MAINTAIN captured | NOT EXECUTED |
| M4 | PostgreSQL 17 — save/restore with `MAINTAIN` | `MAINTAIN` captured (incl. grant option + grantor), restored, verified | Snapshot contains MAINTAIN row; restore exits 0; effective-set mismatch = 0 | Missing MAINTAIN after restore or mismatch > 0 | NOT EXECUTED |
| M5 | PostgreSQL 18 — save/restore with `MAINTAIN` | Same as M4 | Same as M4 | Same as M4 | NOT EXECUTED |
| M6 | PostgreSQL 19+ | Both scripts reject before any ACL change | Immediate NO-GO with supported-range message; ACLs untouched | Script proceeds past version gate | NOT EXECUTED (support not claimed) |
| M7 | PG16 snapshot restored on PG17+ with current `MAINTAIN` | Blocked by cross-version policy; no silent loss | NO-GO before first REVOKE; current MAINTAIN still present; snapshot still VALID | REVOKE executed; MAINTAIN removed without re-grant | NOT EXECUTED |
| M8 | `MAINTAIN` mismatch after restore | Post-restore EXCEPT detects missing/extra `MAINTAIN` | Verification raises EXCEPTION with mismatch count > 0; transaction rolls back; no success notice | Verification reports success with differing ACL | NOT EXECUTED |

Additional invariant checks (static):
- `MAINTAIN` is a table-level privilege only; it is never inserted into `tmp_v9001_column_privs`.
- Version decisions use numeric `server_version_num` in both scripts.
- A PG17+ snapshot restored on PG16 is rejected (`v_snap_ver >= 170000 AND v_cur_ver < 170000`).
- Absence of `MAINTAIN` in a snapshot on PG14–16 does not affect verification (empty set on both sides).

**Verdict basis:** the scenarios are documented with unambiguous PASS/FAIL criteria, but none was executed. Runtime acceptance remains a separate DBA stage.

---

## 7. Revision 4 new scenarios (critical defects)

### 7.1 Version gate boundary scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| V1 | PostgreSQL 18.0 (server_version_num=180000) | Accepted; all operations proceed | Script exits 0; snapshot status VALID | NO-GO raised | NOT EXECUTED |
| V2 | PostgreSQL 18.5 (server_version_num=180005) | Accepted; all operations proceed | Script exits 0; snapshot status VALID | NO-GO raised | NOT EXECUTED |
| V3 | PostgreSQL 18.9 (server_version_num=180009) | Accepted; all operations proceed | Script exits 0; snapshot status VALID | NO-GO raised | NOT EXECUTED |
| V4 | PostgreSQL 13.18 (server_version_num=130018) | Rejected before any ACL change | NO-GO with supported-range message | Script proceeds | NOT EXECUTED |
| V5 | PostgreSQL 19.0 (server_version_num=190000) | Rejected before any ACL change | NO-GO with supported-range message | Script proceeds | NOT EXECUTED |

### 7.2 Role authority scenarios (owner-equivalent session)

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| R1 | Superuser session, multi-grantor ACL | REVOKE proceeds; all grantors cleared | Script exits 0; effective set matches | NO-GO raised or partial clear | NOT EXECUTED |
| R2 | Direct table owner session, multi-grantor ACL | REVOKE proceeds; all grantors cleared | Script exits 0; effective set matches | NO-GO raised or partial clear | NOT EXECUTED |
| R3 | Member of owner role WITH `SET` privilege, multi-grantor ACL | **NO-GO**: script does NOT execute SET ROLE; requires manual DBA SET ROLE before running | NO-GO raised unless DBA executed SET ROLE externally | Script proceeds without SET ROLE | NOT EXECUTED |
| R4 | Member of owner role WITHOUT `SET` privilege, multi-grantor ACL | NO-GO before first REVOKE | NO-GO raised with specific message | REVOKE executed | NOT EXECUTED |
| R5 | Regular role (not owner, not member), multi-grantor ACL | NO-GO before first REVOKE | NO-GO raised with specific message | REVOKE executed | NOT EXECUTED |
| R6 | No multi-grantor ACL, regular role | **NO-GO**: script requires superuser or direct table owner for ALL ACL operations, not just multi-grantor | NO-GO raised with specific message | Script proceeds | NOT EXECUTED |

### 7.3 Multi-grantor REVOKE semantics scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| G1 | Two grantors (owner + user) for same privilege/grantee, owner session | Plain REVOKE clears both entries; residual ACL check passes; normalized effective verification accepts the result regardless of grantor distribution | Post-restore verification: effective set matches; grantor audit shows differences (audit-only) | One entry remains after REVOKE → §4b residual check raises NO-GO before GRANT phase | NOT EXECUTED |
| G2 | Three grantors, superuser session | Plain REVOKE clears all three; residual ACL check passes | Post-restore verification: effective set matches | Any entry remains after REVOKE → §4b residual check raises NO-GO before GRANT phase | NOT EXECUTED |
| G3 | Grantor chain (A→B→C), owner session | REVOKE RESTRICT fails if a dependent grant-option chain prevents removal; the `EXCEPTION WHEN OTHERS` handler in §4 catches the failure and re-raises with precise diagnostics (sqlerrcode, grantee, grantor, privilege, level, offending ACL rows); transaction rolls back | `RAISE EXCEPTION 'RESTRICT REVOKE FAILED...'` raised; no GRANT executed; metadata/backup untouched | REVOKE executed despite chain without diagnostics, or GRANT phase runs after a failed REVOKE | NOT EXECUTED |
| G4 | Column-level multi-grantor, owner session | Plain REVOKE on column clears all grantors; residual ACL check passes | Post-restore verification: effective set matches | Any column entry remains after REVOKE → §4b residual check raises NO-GO before GRANT phase | NOT EXECUTED |

### 7.4 RAISE placeholder scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| RA1 | All RAISE EXCEPTION in restore script | Placeholder count matches argument count | Static grep: no mismatches | Any mismatch | NOT EXECUTED |
| RA2 | All RAISE NOTICE in restore script | Placeholder count matches argument count | Static grep: no mismatches | Any mismatch | NOT EXECUTED |

### 7.5 Grantor audit symmetry scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| GA1 | Grantor missing in current (was in backup) | `v_table_missing_grantor` > 0 reported | Notice shows missing count > 0 | Missing not reported | NOT EXECUTED |
| GA2 | Grantor extra in current (not in backup) | `v_table_extra_grantor` > 0 reported | Notice shows extra count > 0 | Extra not reported | NOT EXECUTED |
| GA3 | Column-level grantor missing | `v_column_missing_grantor` > 0 reported | Notice shows missing count > 0 | Missing not reported | NOT EXECUTED |
| GA4 | Column-level grantor extra | `v_column_extra_grantor` > 0 reported | Notice shows extra count > 0 | Extra not reported | NOT EXECUTED |
| GA5 | is_grantable difference detected | Included in EXCEPT comparison (4-column tuple) | Audit reports difference | Difference not detected | NOT EXECUTED |

### 7.6 Dependent grants detection scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| DG1 | Table grant with grant option, dependent grant-option chain on same table | REVOKE RESTRICT fails on the dependent entry; `EXCEPTION WHEN OTHERS` in §4 catches and re-raises with precise diagnostics; transaction rolls back | `RAISE EXCEPTION 'RESTRICT REVOKE FAILED at table-level stage: privilege=%, grantee=%, grantor=%, sqlerrcode=%, message=%...'` raised; no GRANT executed | REVOKE executed without diagnostics, or GRANT phase runs after a failed REVOKE | NOT EXECUTED |
| DG2 | Column grant with grant option, dependent grant-option chain on same column | REVOKE RESTRICT fails on the dependent entry; `EXCEPTION WHEN OTHERS` in §4 catches and re-raises with precise diagnostics including column name; transaction rolls back | `RAISE EXCEPTION 'RESTRICT REVOKE FAILED at column-level stage: privilege=%, column=%, grantee=%, grantor=%, sqlerrcode=%, message=%...'` raised; no GRANT executed | REVOKE executed without diagnostics, or GRANT phase runs after a failed REVOKE | NOT EXECUTED |
| DG3 | Grant option on table, dependent grant on column (or vice versa) | REVOKE RESTRICT fails on the cross-level dependent entry; caught with diagnostics; transaction rolls back | `RAISE EXCEPTION 'RESTRICT REVOKE FAILED...'` raised; no GRANT executed | REVOKE executed without diagnostics | NOT EXECUTED |
| DG4 | Owner's inherent grant option (not in backup) | Not a blocker: the owner has implicit grant options on every entry; REVOKE under owner authority clears all entries; residual ACL check passes | No NO-GO raised for owner's grants; effective set matches | NO-GO raised for owner's grants (false rejection) | NOT EXECUTED |
| DG5 | PUBLIC WITH GRANT OPTION row in snapshot (`grantee=0, is_grantable=true`) | Rejected during payload validation (§0.6.1) before any ACL change; diagnostic names the forbidden combination | `RAISE EXCEPTION 'NO-GO: Snapshot contains a forbidden PUBLIC WITH GRANT OPTION table-level/column-level privilege row (grantee=0, is_grantable=true)...'` raised; no REVOKE/GRANT executed; backup tables preserved | REVOKE/GRANT executed despite the invalid row | NOT EXECUTED |
| DG6 | Ordinary PUBLIC grant (`grantee=0, is_grantable=false`) in snapshot | Accepted; `REVOKE ... FROM PUBLIC RESTRICT` and `GRANT ... TO PUBLIC` execute normally; normalized effective comparison handles PUBLIC via grantee=0 | No NO-GO raised; effective set matches | NO-GO raised for ordinary PUBLIC (false rejection) | NOT EXECUTED |

### 7.7 REVOKE order scenarios (table vs column)

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| RO1 | Column grant exists, table grant exists for same grantee/privilege | Column REVOKE first (`REVOKE <priv> (<col>) ON app_data.invitations FROM <role>`), then table REVOKE (`REVOKE <priv> ON app_data.invitations FROM <role>`); no double-revoke error | Script exits 0; effective set matches | REVOKE error (duplicate) | NOT EXECUTED |
| RO2 | Column grant only (no table grant) | Column REVOKE succeeds; table REVOKE loop skips (no rows) | Script exits 0; effective set matches | Error on table REVOKE | NOT EXECUTED |
| RO3 | Table grant only (no column grant) | Column REVOKE loop skips; table REVOKE succeeds | Script exits 0; effective set matches | Error on column REVOKE | NOT EXECUTED |

### 7.8 Snapshot overwrite protection scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| OV1 | Save run with existing VALID snapshot | NO-GO before any write; existing snapshot preserved | Script raises exception; existing VALID snapshot untouched | Snapshot overwritten without confirmation | NOT EXECUTED |
| OV2 | Save run with existing CONSUMED snapshot | Proceeds; replaces snapshot atomically | Script exits 0; new snapshot status VALID | Error on clean state | NOT EXECUTED |
| OV3 | Save run with no existing snapshot | Proceeds; creates VALID snapshot | Script exits 0; snapshot status VALID | NO-GO on clean state | NOT EXECUTED |

### 7.9 Target object identity scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| TI1 | Table `app_data.invitations` does not exist | Save/Restore NO-GO before capture/restore | Script raises NO-GO about missing table | Empty VALID snapshot created | NOT EXECUTED |
| TI2 | `app_data.invitations` is a view (relkind='v') | NO-GO: not an ordinary table | Script raises NO-GO about relkind | Script proceeds on view | NOT EXECUTED |
| TI3 | Table exists with valid owner | Save/Restore proceeds normally | Script exits 0 | NO-GO raised | NOT EXECUTED |

### 7.10 Revision 7 targeted remediation scenarios

| # | Scenario | Expected behavior | PASS criterion | FAIL criterion | Execution |
|---|----------|-------------------|----------------|----------------|-----------|
| ID1 | OID changes between initial check and LOCK TABLE | Save detects mismatch after lock | NO-GO raised with OID mismatch | Script proceeds with stale OID | NOT EXECUTED |
| ID2 | Owner changes between initial check and LOCK TABLE | Save detects mismatch after lock | NO-GO raised with owner mismatch | Script proceeds with stale owner | NOT EXECUTED |
| ID3 | OID changes between initial check and LOCK TABLE (restore) | Restore detects mismatch after lock | NO-GO raised with OID mismatch | Script proceeds with stale OID | NOT EXECUTED |
| ID4 | Owner changes between initial check and LOCK TABLE (restore) | Restore detects mismatch after lock | NO-GO raised with owner mismatch | Script proceeds with stale owner | NOT EXECUTED |
| MT1 | Missing metadata table `v9001_privilege_snapshot_meta` | Save creates it; Restore NO-GO if missing | Save exits 0; Restore NO-GO | Restore proceeds without metadata | NOT EXECUTED |
| MT2 | `to_regclass()` returns NULL (regclass, not boolean) | Save uses `IS NULL` check, not `NOT boolean` | Save correctly handles missing table | Save fails with type error | NOT EXECUTED |
| MN1 | MAINTAIN captured on PG14 | Save rejects MAINTAIN on PG<17 | NO-GO raised for MAINTAIN | MAINTAIN accepted on PG14 | NOT EXECUTED |
| MN2 | MAINTAIN captured on PG15 | Save rejects MAINTAIN on PG<17 | NO-GO raised for MAINTAIN | MAINTAIN accepted on PG15 | NOT EXECUTED |
| MN3 | MAINTAIN captured on PG16 | Save rejects MAINTAIN on PG<17 | NO-GO raised for MAINTAIN | MAINTAIN accepted on PG16 | NOT EXECUTED |
| MN4 | MAINTAIN captured on PG17 | Save accepts MAINTAIN on PG>=17 | Script exits 0; MAINTAIN in snapshot | NO-GO raised for MAINTAIN | NOT EXECUTED |
| MN5 | MAINTAIN captured on PG18 | Save accepts MAINTAIN on PG>=17 | Script exits 0; MAINTAIN in snapshot | NO-GO raised for MAINTAIN | NOT EXECUTED |
| GR1 | Column-level GRANT with wrong syntax `ON table.column` | Restore rejects invalid syntax; implements `GRANT <priv> (<col>) ON app_data.invitations TO <role>` and `REVOKE <priv> (<col>) ON app_data.invitations FROM <role> RESTRICT` | Static analysis: correct syntax is `(<col>) ON table`, column list after privilege type before ON; SQL uses this grammar | Invalid `ON table.column` not present in SQL | NOT EXECUTED |
| GR2 | Privilege keyword substituted with `%I` | Restore uses allow-list + `%s` for keywords | Static analysis: `%I` only for identifiers | `%I` used for privilege type | NOT EXECUTED |
| PU1 | PUBLIC in table-level ACL | Restore uses `FROM PUBLIC` / `TO PUBLIC` keyword | Static analysis: PUBLIC not quoted as identifier | PUBLIC passed through `quote_ident`/`%I` | NOT EXECUTED |
| PU2 | PUBLIC in column-level ACL | Restore uses `FROM PUBLIC` / `TO PUBLIC` keyword | Static analysis: PUBLIC not quoted as identifier | PUBLIC passed through `quote_ident`/`%I` | NOT EXECUTED |
| AL1 | Concurrent Save runs | Advisory lock serializes execution | Second run waits, then proceeds or fails cleanly | Both runs proceed simultaneously | NOT EXECUTED |
| SV1 | Snapshot version > current server version | Restore NO-GO before ACL change | NO-GO raised before first REVOKE | Restore proceeds with newer snapshot | NOT EXECUTED |
| SV2 | Snapshot version < current server version (same major) | Restore proceeds if MAINTAIN policy allows | Script exits 0 (if no MAINTAIN conflict) | NO-GO raised incorrectly | NOT EXECUTED |
| NG1 | Restore blocked before any ACL change | All NO-GO checks execute before first REVOKE | Static analysis: all NO-GO blocks (schema/PK validation, version gate, MAINTAIN policy, snapshot age, maintain_supported, PUBLIC WITH GRANT OPTION payload check, grantee OID/name, grantor audit NOTICE, owner-equivalent authority, identity re-verify, column existence, live ACL PUBLIC WITH GRANT OPTION check) precede §4 REVOKE | Any ACL change before NO-GO checks | NOT EXECUTED |
| NV1 | Snapshot `server_version_num` is NULL | Rejected during version gate (§0.2) before any ACL change; diagnostic names the missing version | `RAISE EXCEPTION 'NO-GO: Snapshot metadata server_version_num is NULL. The snapshot was captured without version metadata; capture a new snapshot.'` raised; no REVOKE/GRANT executed | Restore proceeds with NULL version | NOT EXECUTED |
| RS1 | Residual ACL entries after REVOKE phase | §4b asserts `relacl` and every `attacl` are empty before the GRANT phase; if any entry survives, restore is aborted with rollback before any GRANT | `RAISE EXCEPTION 'RESTORE ABORTED BEFORE GRANT PHASE: residual ACL entries remain after the RESTRICT REVOKE loop...'` raised; no GRANT executed; metadata/backup untouched | GRANT phase runs with residual entries; partial restore with unexpected foreign-grantor grants | NOT EXECUTED |
| EP1 | Equivalent effective set, different grantor distribution | §7 normalized comparison accepts the result: key = (scope, grantee, privilege_type); `bool_or(is_grantable)` as effective grant-option flag; grantor-blind | No NO-GO raised; effective set matches | False FAIL due to grantor distribution differences | NOT EXECUTED |
| EP2 | Missing WITH GRANT OPTION masked by ordinary GRANT | `bool_or(is_grantable)` detects the divergence: backup grantable=true vs live grantable=false → missing > 0 → FAIL | `RAISE EXCEPTION 'PRIVILEGE VERIFICATION FAILED (normalized effective set)...'` raised; transaction rolls back | Verification reports success with differing grant-option flag | NOT EXECUTED |
| EP3 | Extra effective privilege not in snapshot | `v_extra_table` / `v_extra_column` > 0 → FAIL; §4b guarantees that such entries can only be issued by the current subject | `RAISE EXCEPTION 'PRIVILEGE VERIFICATION FAILED (normalized effective set)...'` raised; transaction rolls back | Verification reports success with extra privileges | NOT EXECUTED |
| HG1 | Historical grantor role missing in `pg_roles` | §2.2 reports NOTICE (non-blocking); restore proceeds; effective privileges re-granted by the current subject | `RAISE NOTICE 'V9001 RESTORE AUDIT: Snapshot references historical grantor OID(s) that no longer exist in pg_roles: %...'` raised; no NO-GO; GRANT phase executes | NO-GO raised solely because of the missing historical grantor | NOT EXECUTED |

---

## 8. Revision 9 — Final static review verdicts

All scenarios in this document have the following static review status: **READY FOR INDEPENDENT STATIC REVIEW** (based on source-code analysis of Save SQL, Restore SQL, Rollback SQL, and PostgreSQL documentation).

**Execution: NOT EXECUTED** for every scenario. No SQL was executed, no PostgreSQL was launched, no migration/test/build was run. The static review verdict is NOT a claim of factual runtime success; it only asserts that the SQL source, as written, implements the documented behavior and that no static defect was identified.

### 8.1 Cross-artifact consistency (static)

| Check pair | Result | Basis |
|---|---|---|
| Save SQL ↔ Restore SQL | PASS | Same advisory lock key (`schoolpoint.v9001.privilege_save_restore`); same backup-table schema and PK; same allow-list; same PUBLIC OID 0 handling; same MAINTAIN gating; Restore validates every field Save captures. |
| Save SQL ↔ Rollback SQL | PASS | Rollback targets only V9001 migration objects (index, CHECK, NOT NULL, provenance, baseline); does not touch backup/meta tables; separate transaction. |
| Restore SQL ↔ Rollback SQL | PASS | No overlap: Restore operates on ACLs; Rollback operates on schema objects. Both use `ACCESS EXCLUSIVE` on `app_data.invitations` within their own transactions. |
| SQL ↔ Runbook | PASS | Runbook §0.2 describes the actual Restore sequence (advisory lock, payload validation incl. PUBLIC WITH GRANT OPTION, owner-equivalent authority, ACCESS EXCLUSIVE lock + OID re-verify, REVOKE loops with RESTRICT, residual ACL check, GRANT loops, normalized effective verification, grantor audit, backup cleanup, COMMIT). Runbook §0.7 documents the owner-authority requirement and the residual check. Runbook §12 lists the PUBLIC WITH GRANT OPTION prerequisite. |
| SQL ↔ Scenario Verification | PASS | Revision 9 scenarios (DG5, DG6, NV1, RS1, EP1–EP3, HG1) map 1:1 to the implemented checks in Restore SQL §0.2, §0.6.1, §2.2, §4, §4b, §7. |
| Runbook ↔ Scenario Verification | PASS | No contradictions; both describe the same owner-authority requirement, the same residual check, the same PUBLIC WITH GRANT OPTION prevalidation, and the same normalized effective comparison. |
| All artifacts ↔ Task 2.5 requirements | PASS | Independent static acceptance review completed: Save SQL untouched (ACCEPTED status preserved); Restore SQL implements RESTRICT, no CASCADE, transactional atomicity, backup cleanup after successful verification, metadata CONSUMED after verification, PUBLIC handling, MAINTAIN gating, regrole-quoting fix in §4, §7 normalized bool_or effective comparison; Rollback SQL completes in a single transaction with explicit COMMIT and synchronized comments; Runbook accepted; Scenario Verification §2.C/§3.M match the SQL; all scenarios `Execution: NOT EXECUTED`. |

### 8.2 Limitations of the static review

The following aspects **cannot be confirmed without actual PostgreSQL execution** and are explicitly flagged:

1. **Grant-option chain semantics under `RESTRICT`** — the exact error code and message PostgreSQL produces when a dependent grant-option chain blocks a REVOKE. The script handles any error via `EXCEPTION WHEN OTHERS` with `SQLERRCODE`/`SQLERRM`, so the diagnostic is correct regardless of the specific code, but the *triggering condition* (which chains are blocking) is not statically verifiable.
2. **Owner-authority scope for multi-grantor entries** — the assumption that a plain REVOKE under owner authority clears all recorded grantors' entries is based on PostgreSQL documentation; it is not statically verifiable against a specific server version's behavior. The §4b residual check provides a safety net: if the assumption is wrong for any entry, the script aborts before the GRANT phase.
3. **Normalized effective-set comparison in Restore §7** — the live side and the snapshot side are both reduced to the canonical comparison key via subqueries with `GROUP BY` (`grantee, privilege_type` for table level; `column_name, grantee, privilege_type` for column level) and the `bool_or(is_grantable)` aggregate; missing and extra effective privileges are detected through `NOT EXISTS` in both directions. No window functions (`OVER`) are used. This is statically verified but not runtime-confirmed.
4. **Advisory lock serialization under concurrent Save/Restore** — the lock is `pg_advisory_xact_lock` (transaction-scoped); concurrent runs serialize. Statically verified; runtime behavior under psql client timeouts not confirmed.
5. **4-hour snapshot freshness window** — the window is a policy choice, not a correctness requirement. Statically present; suitability for production not confirmed.
6. **Flyway history record after Rollback** — the Rollback script deliberately leaves the Flyway `success=true` row for V9001; a separate DBA confirmation is required to remove it. This is documented in the Rollback NOTICE and Runbook §5.3; not a defect.
7. **regrole quoting in §4 REVOKE loops** — the fix replaces `a.grantee::regrole::text` with `pg_roles.rolname` (via LEFT JOIN) for the value passed to `format(... %I ...)`. This is statically verified but not runtime-confirmed; PL/pgSQL syntax not checked by execution.

### 8.3 Static defect count

No blocking static defects were identified in Save SQL (ACCEPTED, unchanged), Restore SQL (all three review problems resolved; regrole-quoting fix in §4 applied; §7 normalized bool_or effective comparison), or Rollback SQL (explicit COMMIT; comments synchronized). The Runbook (accepted) and Scenario Verification are synchronized with the final SQL. Task 2.5 remediation is complete: all five artifacts synchronized, status set to READY FOR INDEPENDENT STATIC REVIEW (static review, SQL not executed). Task 2.5 is NOT accepted.

---

**End of Scenario Verification v4.7 Revision 9**  
All scenarios `Execution: NOT EXECUTED`. Static analysis only. Runtime validation requires DBA execution in staging.