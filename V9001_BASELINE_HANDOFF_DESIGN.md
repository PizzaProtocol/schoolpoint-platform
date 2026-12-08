# V9001 Baseline Handoff Design — Static Design Only

**Task:** Task 1 — V9001 Baseline Handoff Design  
**Classification:** DESIGN ONLY. No SQL execution, no DB connection, no code changes, no migration, no tests, no builds, no CI, no Git.  
**Status:** READY FOR REVIEW (static analysis of source files only)

---

## Executive Summary

The existing rollback script `rollback_v9001.sql` deletes the operational baseline row from `app_data.migration_rollback_state` (line 442) and then `postrollback_verify_v9001.sql` attempts to read that same row via `SELECT ... INTO STRICT` from `app_data.rollback_verify_artifact`. The header comment of the verify script claims it reads from `rollback_verify_artifact` (populated by `pre_rollback_capture_v9001.sql`), but nothing in the task's file set or Runbook guarantees that capture step is actually executed before rollback. Even if it were, the current design re-reads baseline values from a *separate* artifact table that is itself populated from the same operational row that rollback deletes — creating a fragile cross-session dependency.

This design replaces the fragile cross-table copy with a **single, self-contained, tamper-evident verification record** written into a dedicated persistent table at the moment the rollback succeeds (inside the same transaction as the DROP and baseline cleanup), and then read back by the verifier in a separate session. The verifier never depends on the deleted operational baseline row.

---

## 1. Required Work Item 1 — Files Inspected (Evidence Basis)

| # | File | Role in design analysis |
|---|------|-------------------------|
| 1 | `backend/db/manual/v9001-token-security/rollback_v9001.sql` | Deletes operational baseline (line 442); deletes provenance (line 449); ends with explicit `COMMIT` (line 472). All checks + DROP in ONE transaction under `ACCESS EXCLUSIVE` locks (lines 15–18). |
| 2 | `backend/db/manual/v9001-token-security/preflight_v9001.sql` | Captures baseline into `migration_rollback_state` (lines 368–396) with `ON CONFLICT DO NOTHING`; reads `attnotnull`, column existence, index existence, constraint existence/definition; never overwrites existing baseline (ROW_COUNT <> 1 → NO-GO). |
| 3 | `backend/db/manual/v9001-token-security/postrollback_verify_v9001.sql` | Currently reads baseline from `app_data.rollback_verify_artifact` (line 46) — a table not created by any file in the inspected set except `create_rollback_verify_artifact.sql` (out of the required-five list). Claims to avoid deleted `migration_rollback_state` but introduces a new cross-session dependency. |
| 4 | `backend/db/manual/v9001-token-security/create_migration_rollback_state.sql` | Creates operational baseline table (PRIMARY KEY `migration_version`, 7 boolean/text columns, `captured_at`, NOT NULL constraints, restricted GRANT). |
| 5 | `docs/ai/V9001_RUNBOOK_Token_Security.md` | Defines states A/B/C; mandates rollback only in State C; requires provenance verification before DROP; requires `postrollback_verify_v9001.sql` after rollback (Runbook §5.3 end, §5.4); RB-01 through RB-13 preserved. |
| 6 (supporting) | `backend/db/manual/v9001-token-security/V9001__constrain_token_hash.sql` | Creates `schoolpoint_migration_provenance` with OID/owner/attnum for INDEX, CONSTRAINT, 2×COLUMN_NOT_NULL; migration_id='9001'. |
| 6 (supporting) | `backend/db/manual/v9001-token-security/pre_rollback_capture_v9001.sql` | Copies baseline from `migration_rollback_state` into `rollback_verify_artifact` BEFORE rollback deletes it. Not in the required-five list; referenced only by the verify script header comment. |
| 6 (supporting) | `backend/db/manual/v9001-token-security/create_rollback_verify_artifact.sql` | Creates `rollback_verify_artifact` table (mirror of baseline + `captured_by`, `source_table`). Not in the required-five list. |

---

## 2. Required Work Item 2 — Baseline Values Required by Post-Rollback Verification

From `postrollback_verify_v9001.sql` (Phase 1, lines 32–67) and the verification phases (lines 82–273), the verifier requires exactly these baseline values for `migration_version = '9001'`:

| # | Baseline field | Type | Nullable in schema | Used to verify |
|---|----------------|------|--------------------|----------------|
| B1 | `idx_existed_before` | BOOLEAN | NOT NULL | Index absence/presence after rollback (Phase 2.1) |
| B2 | `chk_format_existed_before` | BOOLEAN | NOT NULL | Constraint absence/presence after rollback (Phase 2.2) |
| B3 | `chk_format_def_before` | TEXT | nullable | Constraint definition match when B2=TRUE (Phase 2.2) |
| B4 | `token_hash_not_null_before` | BOOLEAN | NOT NULL | token_hash NOT NULL state after rollback (Phase 2.4) |
| B5 | `hash_key_id_not_null_before` | BOOLEAN | NOT NULL | hash_key_id NOT NULL state after rollback (Phase 2.4) |
| B6 | `token_hash_existed_before` | BOOLEAN | NOT NULL | token_hash column existence after rollback (Phase 2.3) |
| B7 | `hash_key_id_existed_before` | BOOLEAN | NOT NULL | hash_key_id column existence after rollback (Phase 2.3) |

Additional state verified by the verifier that does **not** come from baseline:
- `migration_rollback_state` row for V9001 must be absent (rollback cleanup check, Phase 3.1)
- `schoolpoint_migration_provenance` rows for V9001 must be absent (rollback cleanup check, Phase 3.2)
- `flyway_schema_history` row for V9001 with `success=true` must remain (Phase 3.3)

---

## 3. Required Work Item 3 — Schema Coverage Analysis

### 3.1 Existing baseline schema (`create_migration_rollback_state.sql`)

The table `app_data.migration_rollback_state` captures exactly fields B1–B7 plus `captured_at`:

```sql
migration_version VARCHAR(20) PRIMARY KEY,
idx_existed_before BOOLEAN NOT NULL,
chk_format_existed_before BOOLEAN NOT NULL,
chk_format_def_before TEXT,
token_hash_not_null_before BOOLEAN NOT NULL,
hash_key_id_not_null_before BOOLEAN NOT NULL,
token_hash_existed_before BOOLEAN NOT NULL,
hash_key_id_existed_before BOOLEAN NOT NULL,
captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
```

### 3.2 Coverage determination

| Baseline value | Captured by existing schema? | Source in preflight | Gap |
|---|---|---|---|
| B1 `idx_existed_before` | ✅ Yes | preflight line 316–322 | None |
| B2 `chk_format_existed_before` | ✅ Yes | preflight line 325–331 | None |
| B3 `chk_format_def_before` | ✅ Yes | preflight line 333–340 | None |
| B4 `token_hash_not_null_before` | ✅ Yes | preflight line 343–345 | None |
| B5 `hash_key_id_not_null_before` | ✅ Yes | preflight line 347–349 | None |
| B6 `token_hash_existed_before` | ✅ Yes | preflight line 352–355 | None |
| B7 `hash_key_id_existed_before` | ✅ Yes | preflight line 357–360 | None |
| `captured_at` (capture timestamp) | ✅ Yes | `now()` default | None |
| Rollback execution timestamp | ❌ No | — | **Gap** — no field records when rollback actually executed |
| Rollback operator / session id | ❌ No | — | **Gap** — no field records who performed the rollback |
| Rollback outcome status | ❌ No | — | **Gap** — no field records success/failure of rollback |
| Rollback source (which script/step) | ❌ No | — | **Gap** — no field records provenance of the handoff |
| Provenance OID/owner/attnum copies | ❌ No | — | **Gap** — verification artifact does not carry OID provenance; rollback already verified OIDs but does not hand them off |

**Conclusion:** The existing baseline schema fully captures B1–B7 (all verification-critical values). The gaps are operational metadata (rollback timestamp, operator, outcome, source), not verification-critical baseline data. No new baseline columns are required for verification correctness.

---

## 4. Recommended Handoff Architecture (Deliverable 1)

### 4.1 Core principle

**The verifier must not read any row that the rollback deletes.** The baseline values needed by verification (B1–B7) are copied into a dedicated, persistent, append-only verification record at the moment the rollback commits — inside the same transaction as the DROP and baseline cleanup — so the handoff is atomic, durable across sessions, and bound to the exact rollback operation.

### 4.2 Architecture components

| Component | Table / Script | Purpose |
|-----------|---------------|---------|
| **Operational baseline** (existing, unchanged) | `app_data.migration_rollback_state` | Captured by pre-flight; read by rollback for provenance checks; **deleted by rollback** (line 442). Unchanged. |
| **Provenance records** (existing, unchanged) | `app_data.schoolpoint_migration_provenance` | Read by rollback for OID/owner/attnum checks; **deleted by rollback** (line 449). Unchanged. |
| **Verification artifact** (existing, repurposed) | `app_data.rollback_verify_artifact` | **New role:** the rollback script itself writes the verification record here (replacing the separate `pre_rollback_capture_v9001.sql` copy step). Read by the verifier in a separate session. Never deleted by rollback. Cleaned by DBA after successful verification. |
| **Rollback script** (modified, out of scope for Task 1 design) | `rollback_v9001.sql` | Writes the verification record (INSERT ... SELECT from baseline, just before DELETE) inside the same transaction as DROP + baseline cleanup + COMMIT. |
| **Verifier script** (modified, out of scope for Task 1 design) | `postrollback_verify_v9001.sql` | Reads the verification record from `rollback_verify_artifact` after rollback commits. Never reads `migration_rollback_state`. |

### 4.3 Why this architecture

- **Survives separate sessions:** The verification record is a committed table row, not a psql variable, temp table, or file. Any later `psql` session can read it.
- **Atomic handoff:** The record is written in the same transaction as the DROP and baseline cleanup. If the rollback transaction rolls back, the record is never visible. If it commits, the record is visible to all subsequent sessions.
- **No dependency on deleted data:** The verifier reads `rollback_verify_artifact`, which persists after `migration_rollback_state` is deleted.
- **Single source of truth:** The record is written directly from the baseline row just before deletion — no separate capture script, no cross-session copy race, no stale-artifact reuse.

### 4.4 Schema change to `rollback_verify_artifact` (required)

The existing `create_rollback_verify_artifact.sql` already defines the table with B1–B7 plus `captured_at`, `captured_by`, `source_table`. To support the rollback-script-write architecture, add these columns:

| New column | Type | Nullable | Purpose |
|---|---|---|---|
| `rollback_executed_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | Timestamp when the rollback transaction committed (handoff time). |
| `rollback_executed_by` | TEXT | NOT NULL DEFAULT current_user | Role/session that performed the rollback. |
| `rollback_outcome` | VARCHAR(20) | NOT NULL DEFAULT 'SUCCESS' | `'SUCCESS'` only — record inserted only on successful rollback commit. |
| `baseline_source_table` | TEXT | NOT NULL DEFAULT 'app_data.migration_rollback_state' | Documents where B1–B7 were copied from (audit traceability). |
| `rollback_script_version` | VARCHAR(20) | NOT NULL DEFAULT '9001' | Binds the artifact to the V9001 rollback operation. |

Access control remains: `REVOKE ALL FROM PUBLIC; GRANT SELECT, INSERT TO migration_user; NO UPDATE/DELETE` — the artifact must not be modified after the rollback writes it.

---

## 5. Exact Lifecycle and Execution Order (Deliverable 2)

The following order assumes the rollback script writes the artifact (the recommended mechanism). Steps marked **[Task 2]** are implementation work for Task 2; Task 1 only designs them.

```
Step 0 (one-time, pre-flight):  DBA runs create_migration_rollback_state.sql
                                    → creates app_data.migration_rollback_state

Step 1 (one-time, pre-flight):  DBA runs create_rollback_verify_artifact.sql
                                    → creates app_data.rollback_verify_artifact
                                    (with the new rollback_* columns above)

Step 2 (pre-flight):            DBA runs preflight_v9001.sql
                                    → validates State A (V9001 not applied)
                                    → captures baseline B1–B7 into migration_rollback_state
                                    → ON CONFLICT DO NOTHING; NO-GO if baseline already exists

Step 3 (migration):             Flyway applies V9001__constrain_token_hash.sql
                                    → creates schoolpoint_migration_provenance + OID records
                                    → adds NOT NULL, CHECK, UNIQUE index

Step 4 (post-flight):           DBA runs postflight_v9001.sql → verifies migration applied correctly

Step 5 (rollback decision):     DBA confirms State C (V9001 success=true, last applied, app stopped)

Step 6 (rollback execution):    DBA runs rollback_v9001.sql
      6a. LOCK invitations + flyway_schema_history (ACCESS EXCLUSIVE)
      6b. Verify State C in flyway_schema_history (single success row, no subsequent)
      6c. READ baseline B1–B7 FROM migration_rollback_state FOR UPDATE  (rollback reads the operational baseline)
      6d. Verify OID/owner/attnum provenance FROM schoolpoint_migration_provenance FOR UPDATE
      6e. Verify all baseline checks (index/constraint did not exist, columns nullable, etc.)
      6f. **WRITE verification record into rollback_verify_artifact** (INSERT ... SELECT B1–B7 + rollback_executed_at/by/outcome FROM the just-read baseline)
      6g. Execute DROP (INDEX, CONSTRAINT, NOT NULL removal)
      6h. DELETE baseline row FROM migration_rollback_state (ROW_COUNT = 1 check)
      6i. DELETE provenance rows FROM schoolpoint_migration_provenance (ROW_COUNT = 4 check)
      6j. COMMIT   ← verification record, DROP, baseline cleanup, provenance cleanup all become durable atomically

Step 7 (post-rollback verification, SEPARATE psql SESSION):
      DBA runs postrollback_verify_v9001.sql
      7a. BEGIN
      7b. READ verification record FROM rollback_verify_artifact WHERE migration_version='9001'
          → INTO STRICT B1–B7 (+ rollback_executed_at, rollback_executed_by, rollback_outcome)
      7c. Validate all B1–B7 are NOT NULL and internally consistent
      7d. Phase 2: Verify restored object state matches B1–B7 (index absent/present, constraint absent/present+def, columns exist, NOT NULL states)
      7e. Phase 3: Verify migration_rollback_state row is GONE; provenance rows are GONE; flyway row REMAINS
      7f. COMMIT + final NOTICE summary

Step 8 (cleanup, DBA after successful verification):  DBA manually deletes the rollback_verify_artifact row for '9001'
                                                      (retention control — see section 8)
```

### 5.1 What changes vs. current design

| Aspect | Current (fragile) | Recommended |
|--------|-------------------|-------------|
| Who writes `rollback_verify_artifact` | Separate `pre_rollback_capture_v9001.sql` (must run before rollback, separate session) | `rollback_v9001.sql` itself, inside the rollback transaction, just before DELETE |
| When is artifact written | Before rollback, as a separate step that DBA might forget or skip | Automatically, atomically with the rollback commit |
| Verifier dependency | Depends on artifact having been pre-copied (no guarantee in required file set) | Depends only on rollback having committed successfully |
| Risk of stale artifact | Artifact could exist from an earlier failed attempt | Artifact written only by a successful rollback commit; outcome='SUCCESS' |

---

## 6. Failure and Recovery Analysis (Deliverable 3)

| Failure scenario | Behavior | Recovery |
|------------------|----------|----------|
| **F1: Rollback transaction fails before COMMIT** (any RAISE EXCEPTION in 6b–6i) | The INSERT into `rollback_verify_artifact` (6f) is part of the same transaction → rolled back. No verification record visible. `migration_rollback_state` row remains intact. | DBA investigates the NO-GO (OID mismatch, baseline missing, etc.). Fix root cause, re-run rollback. No stale artifact exists to confuse the verifier. |
| **F2: Rollback succeeds (COMMIT) but verifier never runs** | Verification record persists in `rollback_verify_artifact` with `rollback_outcome='SUCCESS'`. Baseline and provenance rows are gone. | DBA runs `postrollback_verify_v9001.sql` in a later session. Record is still there (durable across sessions). |
| **F3: Verifier runs but artifact row is missing** (e.g., rollback was run with an older script that didn't write the artifact) | `SELECT ... INTO STRICT` returns 0 rows → NO-GO exception. Verifier aborts safely. | DBA confirms rollback actually completed; if rollback used the new script, the record must exist. If not, manual reconstruction from audit/logs required (documented limitation). |
| **F4: Partial rollback — DROP executed but baseline DELETE not reached** | Impossible under the atomic design: all of 6f–6i are in one transaction. If any statement fails, the whole transaction rolls back, including the artifact INSERT. | N/A — atomic by design. |
| **F5: Repeated rollback attempt after successful rollback** | `rollback_v9001.sql` re-reads `migration_rollback_state` FOR UPDATE → row already deleted → SELECT INTO STRICT returns 0 rows → NO-GO exception. Rollback aborts. No new artifact written. | DBA must manually resolve; the system correctly refuses to re-rollback a already-rolled-back migration. |
| **F6: Stale artifact from an earlier (failed or abandoned) attempt** | The rollback script writes the artifact with `ON CONFLICT ... DO NOTHING` semantics (or fails if row exists). Since rollback itself requires `migration_rollback_state` to exist (which it doesn't after a successful rollback), a second rollback cannot proceed to write a conflicting artifact. If a stale artifact exists from a *previous* V9001 cycle (e.g., migration re-applied and rolled back again), the `migration_version='9001'` PK prevents silent overwrite; the new rollback would either overwrite (DO UPDATE) or abort (DO NOTHING). **Recommended:** `ON CONFLICT (migration_version) DO NOTHING` — if a record already exists, the rollback aborts before DROP, preventing silent reuse of stale data. | DBA manually clears the stale artifact row only after confirming no rollback is in progress. |
| **F7: Unauthorized modification of the artifact** | `REVOKE ALL FROM PUBLIC; GRANT SELECT, INSERT TO migration_user; NO UPDATE/DELETE`. Only `migration_user` can INSERT; no role can UPDATE or DELETE. | DBA reviews audit; any modification attempt fails at the SQL permission layer. |
| **F8: Artifact associated with the wrong rollback operation** | PK `migration_version='9001'` + `rollback_script_version='9001'` binds the record to V9001. `rollback_executed_by` and `rollback_executed_at` record the operator and time. | Verifier checks `migration_version='9001'` and `rollback_outcome='SUCCESS'` before trusting values. |
| **F9: Verifier runs against a database where rollback was never attempted** | No artifact row exists → `SELECT ... INTO STRICT` returns 0 rows → NO-GO. Verifier aborts safely; does not fall back to any other table. | N/A — correct safe failure. |

### 6.1 Transaction rollback behavior (PostgreSQL semantics)

- `rollback_v9001.sql` uses `BEGIN;` … `COMMIT;` (implicit via the leading `BEGIN` on line 12 and explicit `COMMIT` on line 472). All DDL (DROP INDEX, ALTER TABLE) and DML (DELETE, INSERT into artifact) are transactional in PostgreSQL.
- If any RAISE EXCEPTION fires, the entire transaction rolls back: the artifact INSERT is undone, the baseline row is restored, the DROP is undone. No partial state leaks.
- `GET DIAGNOSTICS v_row_count = ROW_COUNT` checks after DELETEs (lines 443–453) run *before* COMMIT; if they fail, the transaction rolls back and nothing is persisted.

---

## 7. Distinguishing Baseline States (Deliverable 4)

The mechanism uses **three independent discriminators** to distinguish baseline captured for the current rollback from earlier or failed attempts:

| Discriminator | Current rollback baseline | Earlier attempt baseline | Incomplete / failed rollback baseline |
|---------------|--------------------------|-------------------------|--------------------------------------|
| **`migration_rollback_state` row exists** | Yes — read by rollback at 6c, deleted at 6h | Yes, but rollback cannot proceed because row was already deleted by a prior successful rollback (SELECT INTO STRICT returns 0 → NO-GO) | Yes, but rollback aborted before 6h → row still exists; no artifact written (transaction rolled back) |
| **`rollback_verify_artifact` row exists** | Yes — written at 6f with `rollback_outcome='SUCCESS'`, `rollback_executed_at` = now, `rollback_executed_by` = operator | Yes, if from a prior successful rollback cycle — but PK `migration_version='9001'` prevents silent overwrite; `ON CONFLICT DO NOTHING` makes the new rollback abort before DROP if a record already exists | No — transaction rolled back before 6f, so no record visible |
| **`rollback_executed_at` / `rollback_executed_by`** | Populated with the current rollback's timestamp and operator | Stale timestamp/operator from an earlier cycle | Absent (no record) |

**Decision rules for the verifier (postrollback_verify_v9001.sql):**

1. Read artifact row where `migration_version='9001'`. If zero rows → NO-GO (no successful rollback handoff exists).
2. Require `rollback_outcome='SUCCESS'`. Any other value → NO-GO.
3. Use B1–B7 from this record. Do **not** read `migration_rollback_state` at all.
4. The verifier does not attempt to distinguish "earlier attempt" vs "current" by itself — that distinction is enforced at rollback time: a rollback cannot write a second artifact for the same `migration_version` without explicitly aborting first (ON CONFLICT DO NOTHING). So any artifact row present at verification time is by construction the artifact of the *most recent successful* V9001 rollback.

---

## 8. Is a Separate Persistent Verification Artifact Necessary? (Deliverable 5)

**Yes.** Rationale:

1. The operational baseline row is **intentionally deleted** by the rollback (line 442). The verifier cannot depend on it — this is the core problem statement.
2. The rollback transaction commits and the psql session ends. Any in-memory state (psql variables, temp tables, session-level context) is lost. A durable table row is the only mechanism that survives separate execution sessions.
3. Provenance records are also deleted (line 449), so they cannot serve as the handoff target either.
4. Flyway history remains but contains no baseline values B1–B7.
5. A file-based artifact (e.g., CSV `\copy`) would be client-side, session-dependent, and not transactionally bound to the rollback commit — violating the durability and atomicity requirements.

Therefore a **separate persistent verification artifact table** (`app_data.rollback_verify_artifact`) is necessary, and it must be written by the rollback script itself (inside the rollback transaction) rather than by a separate pre-rollback capture script, to eliminate the cross-session copy race.

---

## 9. Existing Baseline Fields That Support Verification (Deliverable 6)

All seven baseline fields B1–B7 are captured by the existing `migration_rollback_state` schema and can support verification:

| Field | Verification claim supported |
|-------|------------------------------|
| `idx_existed_before` | Index `uk_invitations_token_hash` must be absent (FALSE) or present (TRUE) after rollback |
| `chk_format_existed_before` | Constraint `chk_invitations_token_hash_format` must be absent (FALSE) or present (TRUE) after rollback |
| `chk_format_def_before` | If B2=TRUE, constraint definition must match captured text after rollback |
| `token_hash_not_null_before` | token_hash NOT NULL state must match after rollback |
| `hash_key_id_not_null_before` | hash_key_id NOT NULL state must match after rollback |
| `token_hash_existed_before` | token_hash column must exist (TRUE) or not exist (FALSE) after rollback |
| `hash_key_id_existed_before` | hash_key_id column must exist (TRUE) or not exist (FALSE) after rollback |

Plus `captured_at` — records when baseline was captured (supports audit, not a verification claim itself).

---

## 10. Verification Claims That Cannot Be Supported by Existing Baseline Data (Deliverable 7)

| Claim | Why baseline data is insufficient | What would be needed (out of scope for Task 1 design, noted as gap) |
|-------|-----------------------------------|---------------------------------------------------------------------|
| Index OID matches provenance | Baseline has no OID column | OID provenance (from `schoolpoint_migration_provenance`, already verified by rollback at 6d) — not hand-off to verifier |
| Constraint OID matches provenance | Baseline has no OID column | Same as above |
| Column attnum matches provenance | Baseline has no attnum column | Same as above |
| Table OID/owner matches provenance | Baseline has no table OID/owner | Same as above |
| Flyway `installed_rank` is highest | Baseline has no rank info | Flyway history query (already done by verifier Phase 3.3) — not baseline-dependent |
| Data quality (no NULL token_hash, no duplicates, format valid) | Baseline captures schema state only, not data | Separate data-quality check (pre-flight already does this pre-migration) |
| Privilege/ACL restoration | Baseline captures no ACL info | Separate privilege save/restore mechanism (already exists via save/restore_privileges scripts) |
| That the rollback was performed by an authorized operator | Baseline has no operator field | `rollback_executed_by` (proposed new artifact column) |

These are **not gaps in the baseline** — they are intentionally out of scope for baseline-based verification. The baseline's purpose (B1–B7) is to confirm schema object restoration matches pre-migration state, which it fully supports.

---

## 11. Security and Integrity Considerations (Deliverable 8)

| Concern | Mitigation |
|-----------|------------|
| **Unauthorized modification of artifact** | `REVOKE ALL FROM PUBLIC; GRANT SELECT, INSERT TO migration_user; NO UPDATE/DELETE`. Only migration_user can insert; no role can update or delete after capture. |
| **Unauthorized rollback writing a fraudulent artifact** | Rollback requires `ACCESS EXCLUSIVE` locks on `invitations` and `flyway_schema_history`, State C verification, OID provenance match, and baseline match — all before the artifact INSERT. A fraudulent rollback would fail these checks. |
| **Stale artifact reuse** | PK `migration_version='9001'` + `ON CONFLICT DO NOTHING` prevents silent overwrite. A second rollback for the same version aborts before DROP if an artifact row already exists (because `migration_rollback_state` row is already gone, the rollback cannot reach the artifact write). |
| **Artifact from wrong migration version** | Verifier filters `WHERE migration_version='9001'` and checks `rollback_script_version='9001'`. |
| **Artifact from a failed rollback** | Failed rollback → transaction rollback → no artifact row visible. Verifier sees zero rows → NO-GO. |
| **Operator accountability** | `rollback_executed_by` (defaults to `current_user`) records who ran the rollback. |
| **Temporal accountability** | `rollback_executed_at` records when the handoff occurred. |
| **Read-only access for verifier** | Verifier only `SELECT`s from the artifact; no write privilege needed. |
| **No secrets in artifact** | The artifact contains only boolean/text/timestamptz metadata — no credentials, no tokens, no PII. |

---

## 12. Implementation Plan for Task 2 (Deliverable 9)

Task 1 is design only. The following is the implementation plan for Task 2 (not executed in this task):

### 12.1 Files to modify (Task 2)

| File | Change |
|------|--------|
| `backend/db/manual/v9001-token-security/create_rollback_verify_artifact.sql` | Add columns: `rollback_executed_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `rollback_executed_by TEXT NOT NULL DEFAULT current_user`, `rollback_outcome VARCHAR(20) NOT NULL DEFAULT 'SUCCESS'`, `rollback_script_version VARCHAR(20) NOT NULL DEFAULT '9001'`. Keep existing `REVOKE ALL / GRANT SELECT, INSERT` access control. |
| `backend/db/manual/v9001-token-security/rollback_v9001.sql` | Add `INSERT INTO app_data.rollback_verify_artifact ... SELECT ... FROM app_data.migration_rollback_state WHERE migration_version='9001' ON CONFLICT (migration_version) DO NOTHING` just before the `DELETE FROM migration_rollback_state` (line 442), inside the same transaction, after all baseline/provenance verification passes and before the DROP phase. Add `GET DIAGNOSTICS` check that exactly 1 row was inserted. |
| `backend/db/manual/v9001-token-security/postrollback_verify_v9001.sql` | No SQL change required if it already reads from `rollback_verify_artifact` (it does, per header). Ensure it checks `rollback_outcome='SUCCESS'` and does NOT read `migration_rollback_state`. (Static review: header claims this already; body reads from `rollback_verify_artifact` line 46.) |

### 12.2 Files to create (Task 2)

None — all required tables already exist or are created by existing scripts. No new files needed.

### 12.3 Files NOT to change (preserved per constraints)

- `rollback_v9001.sql` — **Task 1 constraint: do not change.** Wait — re-reading: the task says "Do not change `rollback_v9001.sql`." This is a hard constraint for Task 1 (design only). For Task 2, the rollback script *must* be modified to write the artifact, OR the artifact write must happen another way.

### 12.4 Constraint conflict resolution (requires user decision)

**Critical finding:** The constraint "Do not change `rollback_v9001.sql`" conflicts with the recommended architecture, which requires the rollback script to write the verification artifact atomically inside the rollback transaction. Two options:

| Option | Description | Trade-off |
|--------|-------------|-----------|
| **A** (recommended) | Modify `rollback_v9001.sql` to write the artifact inside the transaction (Task 2). Violates the "do not change" constraint if it applies to Task 2 as well. | Cleanest atomic handoff; no separate capture step; verifier always gets a consistent record. |
| **B** | Keep `rollback_v9001.sql` unchanged. Use a separate `pre_rollback_capture_v9001.sql` step (already exists) to copy baseline → artifact before rollback. Verifier reads artifact. | Preserves the "do not change rollback" constraint, but reintroduces the cross-session copy race: if capture is skipped/forgotten/failed, the verifier has no artifact and aborts. Less safe. |

**Decision required from user:** Does the "Do not change `rollback_v9001.sql`" constraint apply only to Task 1 (design), or also to Task 2 (implementation)? If it applies to Task 2, Option B is the only path, and its risks must be accepted or mitigated by runbook enforcement (mandatory capture step before rollback, with exit-code gating).

### 12.5 Runbook updates (Task 2, documentation only)

- Update `docs/ai/V9001_RUNBOOK_Token_Security.md` §5.3 to document that rollback writes the verification artifact atomically, and that verification reads from `rollback_verify_artifact` (not the deleted `migration_rollback_state`).
- Add the new artifact columns to the artifact table description.
- Add rollback artifact presence as a prerequisite for running the verifier.

### 12.6 Testing (Task 2 — not executed per constraints)

Static review only per constraints. No SQL execution, no tests, no builds. Runtime validation (DBA execution in staging) is a separate stage outside this task.

---

## 13. Preservation of RB-01 through RB-13

All previously accepted decisions are preserved. This design does not alter:
- RB-01 through RB-08 (not directly referenced in the inspected files but assumed accepted per constraints)
- RB-09: NULL checks for baseline boolean fields — preserved (verifier validates B1–B7 are NOT NULL)
- RB-10: NULL checks for provenance OID/owner/attnum — preserved (unchanged in rollback)
- RB-11 through RB-13 — preserved (no changes to provenance, locking, or Flyway history handling)

---

## 14. Acceptance Criteria Checklist

| Criterion | Status in this design |
|-----------|----------------------|
| Verifier does not depend on the deleted operational baseline | ✅ Verifier reads `rollback_verify_artifact`, not `migration_rollback_state` |
| Baseline handoff survives separate execution sessions | ✅ Committed table row; readable by any later psql session |
| Stale or unrelated baseline data cannot silently be reused | ✅ PK on `migration_version` + `ON CONFLICT DO NOTHING`; verifier checks `rollback_outcome='SUCCESS'` |
| Failed rollback attempts cannot be mistaken for successful rollbacks | ✅ Failed rollback → transaction rollback → no artifact row; verifier sees zero rows → NO-GO |
| Design does not require restoring deleted operational baseline or provenance records merely to run verification | ✅ Verifier reads only `rollback_verify_artifact` + live catalog tables |
| All limitations explicitly documented | ✅ Section 15 |

---

## 15. Limitations and Open Questions

1. **`rollback_v9001.sql` modification constraint:** The recommended architecture requires modifying `rollback_v9001.sql` to write the artifact inside the transaction. The task constraint says "Do not change `rollback_v9001.sql`." If this constraint applies to Task 2, the separate `pre_rollback_capture_v9001.sql` capture step must be used instead, with its cross-session copy race accepted and mitigated by runbook-enforced exit-code gating.

2. **`rollback_verify_artifact` table is not in the required-five file list:** It is created by `create_rollback_verify_artifact.sql` and populated by `pre_rollback_capture_v9001.sql`, both of which exist in the directory but were not in the required inspection list. The design assumes this table exists (it does, per the file system).

3. **No runtime execution performed:** This is static design only. No SQL was executed, no PostgreSQL was connected, no migration was run. Runtime behavior (transactional DDL, advisory lock interactions, `ON_ERROR_STOP` exit codes) must be validated by DBA execution in staging (Task 2 or later).

4. **Artifact cleanup/retention:** The design leaves artifact cleanup to a manual DBA step (Step 8). No automated retention policy is proposed; this is a deliberate decision to avoid premature deletion before verification.

5. **Repeated V9001 cycles:** If V9001 is re-applied (new migration) and rolled back again, the `migration_version='9001'` PK means the artifact from the previous cycle would conflict. `ON CONFLICT DO NOTHING` would cause the new rollback to abort before DROP. DBA must manually clear the old artifact row before a new rollback cycle. This is a documented operational procedure, not a defect.

---

## 16. Sign-off

**Task:** Task 1 — V9001 Baseline Handoff Design  
**Type:** STATIC DESIGN ONLY — no implementation performed  
**Delivered:** Design document (this file)  
**Next stage:** Task 2 (implementation), contingent on user decision regarding the `rollback_v9001.sql` modification constraint (Section 12.4)

---

*End of design document. All analysis is based on static inspection of source files only. No SQL executed, no database connected.*
