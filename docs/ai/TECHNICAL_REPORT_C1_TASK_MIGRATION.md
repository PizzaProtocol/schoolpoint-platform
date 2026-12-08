# Technical Report: Flyway Migration C.1 — Task Table Creation and Data Migration

> **Status note on identifiers.** UUID types stated in this report for Task and Option identifiers, including `task.id`, `question_option.id`, `question_option.task_id` and the generated Task IDs, match current Java declarations and remain valid. Migration-specific details describe the C.1/V219 state and are retained as historical context. Current consolidated contracts: `docs/ai/exercise-snapshot-cow.md`.

## 1. Created Flyway Migration File

**Path:** `backend/src/main/resources/db/migration/V219__create_task_table_and_migrate_data.sql`

**Migration Number:** V219 (next free number after V218 — highest in Monorepo; V196 and V218 already exist)

---

## 2. Complete List of DDL Changes

| # | Operation | Object | Details |
|---|-----------|--------|---------|
| 1 | `CREATE TABLE` | `task` | New table with columns: `id` (UUID PK, `gen_random_uuid()`), `question_version_id` (UUID FK → `question_version.id`, NOT NULL), `position` (INT NOT NULL DEFAULT 1), `task_type` (VARCHAR(30) NOT NULL), `content` (TEXT NOT NULL), `content_json` (JSONB), `general_explanation` (TEXT), `step_by_step_solution` (TEXT), `version` (BIGINT NOT NULL DEFAULT 0), `created_at` (TIMESTAMP NOT NULL DEFAULT NOW()), `updated_at` (TIMESTAMP NOT NULL DEFAULT NOW()) |
| 2 | `CREATE INDEX` | `idx_task_question_version` | On `task(question_version_id)` for lookup by parent |
| 3 | `ADD CONSTRAINT` | `fk_task_question_version` | FK `task.question_version_id → question_version.id` |
| 4 | `ADD CONSTRAINT` | `uk_task_question_version_position` | UNIQUE `(question_version_id, position)` DEFERRABLE INITIALLY DEFERRED |
| 5 | `INSERT` | `task` | One row per existing `question_version` (position=1, data copied) |
| 6 | `ADD COLUMN` | `question_option.task_id` | UUID, initially nullable |
| 7 | `CREATE INDEX` | `idx_question_option_task_id` | On `question_option(task_id)` |
| 8 | `UPDATE` | `question_option` | Set `task_id` from corresponding `task` (join on `question_version_id` + `position=1`) |
| 9 | `VALIDATION` | `DO $$ ... $$` | Assert zero `task_id IS NULL` rows in `question_option` |
| 10 | `ALTER COLUMN` | `question_option.task_id` | SET NOT NULL |
| 11 | `ADD CONSTRAINT` | `fk_question_option_task` | FK `question_option.task_id → task.id` |
| 12 | `ADD CONSTRAINT` | `uk_question_option_task_order` | UNIQUE `(task_id, order_number)` DEFERRABLE INITIALLY DEFERRED |

**No DROP operations** — all legacy columns in `question_version` (`question_text`, `question_type`, `content_json`, `explanation`) and `question_option.question_version_id` are preserved for backward compatibility.

> **Note on PostgreSQL FK indexes:** PostgreSQL does **not** automatically create indexes on foreign key columns. The indexes `idx_task_question_version` and `idx_question_option_task_id` are created explicitly in this migration. The original tables `question_version` and `question_option` (created in V7) also had no explicit indexes on their FK columns — only the implicit indexes from PRIMARY KEY constraints.

---

## 3. Data Migration Algorithm

### Phase 1: Task Creation (1:1 mapping)
```sql
INSERT INTO task (id, question_version_id, position, task_type, content, content_json,
                  general_explanation, step_by_step_solution, version, created_at, updated_at)
SELECT gen_random_uuid(), qv.id, 1,
       qv.question_type,
       qv.question_text,
       qv.content_json,
       qv.explanation,
       NULL,          -- step_by_step_solution: no legacy source
       0,
       qv.created_at,
       qv.created_at
FROM question_version qv;
```
- **One Task per QuestionVersion** — legacy model had exactly one logical task per version
- `position = 1` — first (and only) task in the new collection
- `task_type ← question_type` — direct enum value copy (VARCHAR(30))
- `content ← question_text` — main question text
- `content_json ← content_json` — structured content for INPUT/FILL_GAPS/SENTENCE_BUILDER
- `general_explanation ← explanation` — legacy explanation field
- `step_by_step_solution = NULL` — new field, no source data in v5.0
- `version = 0` — optimistic lock starts at 0
- `created_at/updated_at ← qv.created_at` — preserve original timestamp

### Phase 2: QuestionOption Re-parenting
```sql
-- Add nullable column first
ALTER TABLE question_option ADD COLUMN task_id UUID;

-- Update via join on question_version_id + position=1
UPDATE question_option qo
SET task_id = t.id
FROM task t
WHERE qo.question_version_id = t.question_version_id
  AND t.position = 1;

-- Validate all rows migrated
-- (raises exception if any NULL remains)

-- Enforce NOT NULL + FK
ALTER TABLE question_option ALTER COLUMN task_id SET NOT NULL;
ALTER TABLE question_option ADD CONSTRAINT fk_question_option_task
    FOREIGN KEY (task_id) REFERENCES task(id);
```
- **Preserves all QuestionOption UUIDs** — no row recreation, only FK update
- **Preserves all columns** — `text`, `is_correct`, `order_number`, `created_at`, `version` unchanged
- **Unique constraint** on `(task_id, order_number)` prevents duplicate ordering within a Task

---

## 4. Field Mapping Table (Legacy → New)

| Legacy Table | Legacy Column | New Table | New Column | Notes |
|--------------|---------------|-----------|------------|-------|
| `question_version` | `id` | `task` | `question_version_id` | FK, NOT NULL |
| `question_version` | `question_type` | `task` | `task_type` | VARCHAR(30), enum value copied |
| `question_version` | `question_text` | `task` | `content` | TEXT, NOT NULL |
| `question_version` | `content_json` | `task` | `content_json` | JSONB, nullable (NULL for choice-based types) |
| `question_version` | `explanation` | `task` | `general_explanation` | TEXT, nullable |
| `question_version` | *(none)* | `task` | `step_by_step_solution` | TEXT, initialized NULL |
| `question_version` | `created_at` | `task` | `created_at` | Preserved |
| `question_version` | `created_at` | `task` | `updated_at` | Initialized = created_at |
| `question_option` | `question_version_id` | `question_option` | `task_id` | Updated via join, now NOT NULL FK |
| `question_option` | `id` | `question_option` | `id` | **Unchanged** (UUID preserved) |
| `question_option` | `text` | `question_option` | `text` | Unchanged |
| `question_option` | `is_correct` | `question_option` | `is_correct` | Unchanged |
| `question_option` | `order_number` | `question_option` | `order_number` | Unchanged |
| `question_option` | `created_at` | `question_option` | `created_at` | Unchanged |
| `question_option` | `version` | `question_option` | `version` | Unchanged |

---

## 5. Justification for DDL/DML Operation Order

| Step | Operation | Why This Order |
|------|-----------|----------------|
| 1 | Create `task` table with FK to `question_version` | Parent table must exist before children; FK validates parent existence at insert time |
| 2 | Create index on `task.question_version_id` | Optimizes the INSERT SELECT and subsequent UPDATE join |
| 3 | Add UNIQUE constraint on `(question_version_id, position)` | Enforces invariant before data insert; DEFERRABLE allows bulk insert |
| 4 | INSERT Tasks from `question_version` | Single set-based operation; no row-by-row processing; leverages DB parallelism |
| 5 | Add nullable `task_id` to `question_option` | Cannot add NOT NULL column to non-empty table without default; nullable allows staged update |
| 6 | Create index on `question_option.task_id` | Speeds up the UPDATE join (hash join on indexed column) |
| 7 | UPDATE `question_option` SET `task_id` | Join on `question_version_id` + `position=1` is deterministic (1:1 mapping) |
| 8 | Validate zero NULL `task_id` | Fails migration early if data inconsistency detected (e.g., orphan QuestionOptions) |
| 9 | ALTER `task_id` SET NOT NULL + FK | Only after validation passes; FK requires NOT NULL column |
| 10 | UNIQUE `(task_id, order_number)` on `question_option` | Enforces ordering invariant within new parent; DEFERRABLE for transactional safety |

**Key principles:**
- **FK before data insert** — parent referential integrity enforced at load time
- **Nullable → validated → NOT NULL** — standard pattern for non-empty table migration
- **Set-based SQL** — no procedural loops; single INSERT and single UPDATE for all rows
- **DEFERRABLE UNIQUE** — allows bulk operations without intermediate constraint violations
- **Validation DO block** — fails fast with clear message if data quality issues exist

---

## 6. Backward Compatibility Analysis

### Preserved for JPA/Backend Compatibility
| Table | Column | Reason |
|-------|--------|--------|
| `question_version` | `question_text` | `QuestionVersionEntity.questionText` field still mapped |
| `question_version` | `question_type` | `QuestionVersionEntity.questionType` field still mapped |
| `question_version` | `content_json` | `QuestionVersionEntity.contentJson` field still mapped |
| `question_version` | `explanation` | `QuestionVersionEntity.explanation` field still mapped |
| `question_option` | `question_version_id` | `QuestionOptionEntity.questionVersion` @ManyToOne still mapped |

### NOT Modified (Out of Scope per C.1)
- `ExerciseSnapshotV1` / JSONB snapshots — unchanged
- `QuestionAttemptEntity` — references `question_version_id`, unchanged
- `QuizAnswerEntity` — references `question_version_id`, unchanged
- `PdfExerciseAttemptEntity` — unchanged
- `ExerciseReference.snapshot` JSONB — unchanged
- `question.activity_id` — already dropped in V157
- `question.exercise_id` — unchanged (ownership unchanged)

### JPA Entity Changes Required in C.2–C.5
The following Java classes will need updates (see Section 9 for full list):
- `QuestionVersionEntity` — replace `@OneToMany options` with `@OneToMany tasks`
- `QuestionOptionEntity` — change `@ManyToOne questionVersion` → `@ManyToOne task`
- New `TaskEntity` class required
- `QuestionCommandService`, `QuestionMapper`, `QuestionContentValidator` — adapt to Task structure
- DTOs: `QuestionVersionResponse`, `QuestionOptionResponse`

---

## 7. Risk Analysis and Data Quality Findings

### Identified Edge Cases (Handled by Migration)

| Edge Case | Handling |
|-----------|----------|
| `QuestionVersion` without `QuestionOption` | Task created with position=1; no QuestionOptions to reparent — valid |
| `QuestionVersion` with 1 option | Single QuestionOption updated to point to Task — valid |
| `QuestionVersion` with multiple options | All QuestionOptions updated to same Task; `uk_question_option_task_order` enforces unique `order_number` |
| `content_json = NULL` | Copied as NULL to `task.content_json` — valid for choice-based types |
| `explanation = NULL` | Copied as NULL to `task.general_explanation` — valid |
| `QuestionVersion` with any status (DRAFT/PUBLISHED/ARCHIVED/IN_REVIEW) | Task created regardless of status — migration is structural, not status-dependent |
| `QuestionVersion` without published version | Task still created — migration operates on all versions |
| Multiple historical versions per Question | Each gets its own Task (position=1) — correct 1:1 mapping |
| Orphan `QuestionOption` (FK to non-existent `QuestionVersion`) | **NOT HANDLED** — validation DO block will raise exception; such data indicates pre-existing corruption |

### Risks Requiring Attention

| Risk | Severity | Mitigation |
|------|----------|------------|
| Orphan `QuestionOption` rows (FK to deleted/missing `QuestionVersion`) | **HIGH** | Validation DO block fails migration with clear error. Must be cleaned up before applying migration. |
| Existing duplicate `order_number` within a `QuestionVersion` | **MEDIUM** | UNIQUE constraint on `(task_id, order_number)` will fail if duplicates exist. Pre-migration check recommended: `SELECT question_version_id, order_number, COUNT(*) FROM question_option GROUP BY question_version_id, order_number HAVING COUNT(*) > 1` |
| Large data volume (performance) | **LOW** | Single INSERT + single UPDATE; indexes support join; UUID generation via `gen_random_uuid()` is fast. For >1M rows consider batching, but current scale appears manageable. |
| `question_version_id` FK in `question_option` not dropped | **DESIGN** | Intentional for C.1 backward compatibility. Will be addressed in C.3 (JPA entity migration). |

### Pre-Migration Checks Recommended
```sql
-- Check for orphan QuestionOptions
SELECT COUNT(*) FROM question_option qo
LEFT JOIN question_version qv ON qo.question_version_id = qv.id
WHERE qv.id IS NULL;

-- Check for duplicate order_numbers per QuestionVersion
SELECT question_version_id, order_number, COUNT(*)
FROM question_option
GROUP BY question_version_id, order_number
HAVING COUNT(*) > 1;

-- Verify question_version has no NULL question_text (NOT NULL in schema)
SELECT COUNT(*) FROM question_version WHERE question_text IS NULL;
```

---

## 8. Manual Verification Queries (Post-Migration)

After migration execution, run these to verify correctness:

### 8.1 Counts Match
```sql
-- 1 Task per QuestionVersion
SELECT
    (SELECT COUNT(*) FROM question_version) AS qv_count,
    (SELECT COUNT(*) FROM task) AS task_count,
    (SELECT COUNT(*) FROM question_option) AS qo_count;
-- Expect: qv_count = task_count, qo_count unchanged
```

### 8.2 Content Mapping Correct
```sql
SELECT qv.id AS qv_id,
       qv.question_text, t.content,
       qv.question_type, t.task_type,
       qv.content_json, t.content_json,
       qv.explanation, t.general_explanation,
       t.step_by_step_solution
FROM question_version qv
JOIN task t ON t.question_version_id = qv.id
WHERE t.position = 1;
-- Expect: question_text=content, question_type=task_type, content_json=content_json,
--         explanation=general_explanation, step_by_step_solution IS NULL
```

### 8.3 QuestionOption Integrity
```sql
-- All QuestionOptions have task_id
SELECT COUNT(*) FROM question_option WHERE task_id IS NULL;
-- Expect: 0

-- All task_id point to valid Tasks
SELECT COUNT(*) FROM question_option qo
LEFT JOIN task t ON qo.task_id = t.id
WHERE t.id IS NULL;
-- Expect: 0

-- UUIDs preserved (sample)
SELECT id FROM question_option LIMIT 10;
-- Expect: same UUIDs as pre-migration
```

### 8.4 Structural Constraints
```sql
-- No Task without QuestionVersion
SELECT COUNT(*) FROM task WHERE question_version_id IS NULL;
-- Expect: 0

-- No duplicate positions per QuestionVersion
SELECT question_version_id, position, COUNT(*)
FROM task
GROUP BY question_version_id, position
HAVING COUNT(*) > 1;
-- Expect: no rows

-- No duplicate order_numbers per Task
SELECT task_id, order_number, COUNT(*)
FROM question_option
GROUP BY task_id, order_number
HAVING COUNT(*) > 1;
-- Expect: no rows

-- All Tasks have position = 1 (migration invariant)
SELECT DISTINCT position FROM task;
-- Expect: only 1
```

---

## 9. Java Classes Requiring Changes in C.2–C.5

### Core Domain Entities (C.2)
| Class | Location | Change |
|-------|----------|--------|
| `TaskEntity` | `assessment/domain/TaskEntity.java` | **NEW** — JPA entity for `task` table |
| `QuestionVersionEntity` | `assessment/domain/QuestionVersionEntity.java` | Replace `List<QuestionOptionEntity> options` with `List<TaskEntity> tasks`; add cascade/orphanRemoval |
| `QuestionOptionEntity` | `assessment/domain/QuestionOptionEntity.java` | Change `@ManyToOne questionVersion` → `@ManyToOne task`; update FK column to `task_id` |

### Application Services & Validation (C.3)
| Class | Location | Change |
|-------|----------|--------|
| `QuestionCommandService` | `assessment/application/service/QuestionCommandService.java` | Task CRUD operations (add/update/remove/reorder tasks within version) |
| `QuestionContentValidator` | `assessment/application/validation/QuestionContentValidator.java` | Validate per-Task (not per-Version) — options, content_json, correct answers |
| `QuestionVersionService` | `assessment/application/service/QuestionVersionService.java` | Adapt version copy/publish logic to Task collection |

### Mappers & DTOs (C.3–C.4)
| Class | Location | Change |
|-------|----------|--------|
| `QuestionMapper` | `assessment/application/mapper/QuestionMapper.java` | Map `TaskEntity` → `TaskResponse`; nest Options under Task |
| `QuestionVersionResponse` | `assessment/application/dto/QuestionVersionResponse.java` | Replace `List<QuestionOptionResponse> options` with `List<TaskResponse> tasks` |
| `QuestionOptionResponse` | `assessment/application/dto/QuestionOptionResponse.java` | Add `taskId` field; remove `questionVersionId` |
| **New** `TaskResponse` | `assessment/application/dto/TaskResponse.java` | **NEW** — DTO for Task with nested options |

### Controllers & API (C.4)
| Class | Location | Change |
|-------|----------|--------|
| `QuestionBankController` | `assessment/controller/QuestionBankController.java` | Update endpoints for Task operations (add/update/remove/reorder) |
| `QuestionAnswerController` | `assessment/controller/QuestionAnswerController.java` | Answer checking now resolves Task → Options |

### Snapshot & Attempt Infrastructure (C.5)
| Class | Location | Change |
|-------|----------|--------|
| `ExerciseSnapshotFactory` / `ExerciseSnapshotV1/V2` | `education/domain/document/` | Snapshot structure to include Task array |
| `QuestionAttemptEntity` | `assessment/domain/QuestionAttemptEntity.java` | May need `task_id` alongside `question_version_id` |
| `QuizAnswerEntity` | `assessment/domain/QuizAnswerEntity.java` | May need `task_id` for per-task answer tracking |
| `ProgramDraftFactory` | `education/application/service/ProgramDraftFactory.java` | Exercise→Question→Task mapping for draft creation |

---

## 10. Summary of Compliance with Acceptance Criteria

| # | Criterion | Status |
|---|-----------|--------|
| 1 | Flyway migration created with next free number (V219) | ✅ |
| 2 | `task` table created with all required columns | ✅ |
| 3 | One Task per existing QuestionVersion (position=1) | ✅ |
| 4 | All QuestionOptions reparented to Task (FK updated) | ✅ |
| 5 | QuestionOption UUIDs preserved | ✅ |
| 6 | Legacy `question_version` columns preserved | ✅ |
| 7 | FKs, UNIQUE constraints, indexes added | ✅ |
| 8 | No assumptions on data (handles NULLs, all statuses) | ✅ |
| 9 | Migration not executed (file only) | ✅ |
| 10 | No Java code modified | ✅ |

---

## 11. Definition of Done Checklist

- [x] Migration file created at correct path with correct version number (V219)
- [x] Full DDL/DML listing documented
- [x] Data migration algorithm described
- [x] Field mapping table provided
- [x] Operation order justified
- [x] Backward compatibility analyzed
- [x] Risks and edge cases identified
- [x] Verification queries provided
- [x] Downstream Java changes listed
- [x] No code executed, no tests run, no DB connection made

---

## 12. Repository State Verification

**Main Repository:** `/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo`
**Git Remote:** `git@github.com:PizzaProtocol/schoolpoint-platform.git`
**Branch:** `main`

**Git Status Before:**
- 54 modified/untracked files (existing active development work)
- No changes to existing migration files V196, V218

**Files Created:**
1. `backend/src/main/resources/db/migration/V219__create_task_table_and_migrate_data.sql`
2. `docs/ai/TECHNICAL_REPORT_C1_TASK_MIGRATION.md`

**Git Status After:** (to be verified after creation)
- 56 files changed (54 existing + 2 new)
- No existing files modified
- No deletions of existing migrations

---

**Report Prepared:** 2026-11-12  
**Migration File:** `V219__create_task_table_and_migrate_data.sql`  
**Next Steps:** C.2 — JPA Entity Migration (TaskEntity, QuestionVersionEntity, QuestionOptionEntity)