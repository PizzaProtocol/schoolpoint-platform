# Iteration 3 — Curriculum Restore Analysis

## Step 1: Current Model Investigation (✓ Done)

### Confirmed infrastructure already in place

| Artifact | Status | Location |
|---|---|---|
| `CURRICULUM_RESTORE` permission | ✅ exists | `PermissionCode.java:245` |
| `PROGRAM_CURRICULUM_RESTORE` permission | ✅ exists | `PermissionCode.java:255` |
| `CURRICULUM_RESTORED` audit event | ✅ exists (unwired) | `AuditEventType.java:234` |
| `CURRICULUM_RESTORE_FAILED` audit event | ✅ exists (unwired) | `AuditEventType.java:235` |
| `ContentBaseEntity.restore(userId)` | ✅ exists | `ContentBaseEntity.java:72-77` |
| `uk_curriculum_grade_subject_grade_level` | ✅ replaced by partial unique index | V96/V97 |
| i18n translations for "restore" permissions | ✅ exist | V23 |
| Localized RU descriptions | ✅ exist | V23 |

### Key gaps

| Gap | Detail |
|---|---|
| No `restore()` in `CurriculumService` | Method must be added |
| No `restore` endpoint in `CurriculumController` | Endpoint must be added |
| No restore-specific DTO | May need a simple request/response |
| Audit events not wired | `CURRICULUM_RESTORED`/`_FAILED` exist but unused |

### Architectural decision: No new `RESTORED` status

**Decision**: `CurriculumStatus` remains `{ DRAFT, PUBLISHED, ARCHIVED }`. A new `RESTORED` value is NOT introduced.

**Rationale**: Restore only changes the soft-delete flag (`isDeleted`), not the business status. The status the Curriculum had at the time of deletion is preserved:
- `DRAFT` → after Restore → still `DRAFT`
- `PUBLISHED` → after Restore → still `PUBLISHED`
- `ARCHIVED` → after Restore → still `ARCHIVED`

`ContentBaseEntity.restore(userId)` already implements this semantics (clears `deletedAt`/`isDeleted`/`deletedBy` without touching status fields).

---

## Step 2: Lifecycle Model

### Current state

```
DRAFT ──→ PUBLISHED ──→ ARCHIVED
  ↑            │              │
  └────────────┴──────────────┘
               (implicit)
          ┌───── DELETED ─────┐
          │  (isDeleted=true) │
          └───────────────────┘
```

### With Restore

```
DRAFT ──→ PUBLISHED ──→ ARCHIVED
  ↑            │              │
  └────────────┴──────────────┘
          DELETED
          ──restore──→ original status preserved (DRAFT|PUBLISHED|ARCHIVED)
```

**Design decision**: Restore preserves the original status the Curriculum had at the time of deletion. `ContentBaseEntity.restore()` already implements this (it only clears `isDeleted`/`deletedAt`/`deletedBy`). No new `CurriculumStatus.RESTORED` value needed.

---

## Step 2b: Restore Preconditions

Restore MUST validate ALL conditions before modifying data. If ANY precondition is violated, the operation fails with the corresponding error:

| # | Precondition | Check | Error on failure |
|---|---|---|---|
| 1 | Curriculum exists | `findById(id)` — find regardless of `isDeleted` flag | 404 NOT_FOUND |
| 2 | Curriculum is soft-deleted | `curriculum.isDeleted() == true` | 400 CURRICULUM_NOT_DELETED |
| 3 | GradeSubject exists and is not deleted | `gradeSubjectRepository.findByIdAndIsDeletedFalse(curriculum.gradeSubject.id)` | 404 GRADESUBJECT_NOT_FOUND |
| 4 | Program exists and is not deleted | `programRepository.findByIdAndIsDeletedFalse(gradeSubject.program.id)` | 404 PROGRAM_NOT_FOUND |
| 5 | Partial unique index not violated | No active (`isDeleted=false`) curriculum with same `(grade_subject_id, grade_level)` exists | 409 CURRICULUM_RESTORE_CONFLICT |
| 6 | User has `CURRICULUM_RESTORE` permission | `@PreAuthorize` on controller method | 403 FORBIDDEN |

**Notes:**
- Precondition #5 is enforced by the DB partial unique index `uq_curriculum_grade_subject_grade_level_active` as a final safety net, but the service should attempt to detect it early and return a clean error.
- Preconditions #3 and #4 protect against orphan restore: if the parent hierarchy (GradeSubject → Program) was deleted, restoring the Curriculum alone would create an inconsistent state.
- Preconditions are evaluated BEFORE `restore()` is called on the entity. If a parent was deleted between validation and flush (race), the DB FK constraint provides a final safety net.

---

## Step 3: Business Rules

### Preconditions
1. Curriculum must exist in DB and have `isDeleted = true`
2. No active (`isDeleted = false`) Curriculum with same `(grade_subject_id, grade_level)` — partial unique index `uq_curriculum_grade_subject_grade_level_active` enforces this
3. Caller must have `CURRICULUM_RESTORE` permission
4. Optimistic locking `@Version` field must match (concurrent deletion prevention)

### Postconditions
1. `isDeleted = false`, `deletedAt = null`, `deletedBy = null`
2. `updatedBy` set to restoring user
3. Audit event `CURRICULUM_RESTORED` recorded
4. Curriculum immediately visible in all queries (no queries filter by status, only by `isDeleted`)
5. All children (Topic → Lesson → Activity) remain unchanged — they were never soft-deleted with the parent

### Conflict resolution
If a curriculum with the same `(grade_subject_id, grade_level)` is already active, restore MUST fail with **409 Conflict**. The user must manually resolve the conflict (archive/delete the active curriculum first).

### No cascade needed
Curriculum soft-delete does NOT cascade to children (verified). Children maintain their own `isDeleted` and are only filtered via joins. Restoring the parent automatically makes the full hierarchy accessible again.

---

## Step 4: Restore Policy — Scenario Mapping

| Scenario | Behavior | Conflict risk? |
|---|---|---|
| **Accidental delete** | Simple restore, preserve status | Low — no active duplicate likely |
| **Version rollback** | Must archive current version first, then restore old version | High — same (grade_subject_id, grade_level) will conflict |
| **Import error** | Delete bad curriculum, restore previous version | Medium — depends on timing |
| **Mass archive mistake** | Batch restore each curriculum individually | Low — no active duplicates |

---

## Step 5: API Design

### Endpoint

```
POST /api/v1/curricula/{id}/restore
```

### Request

Optional `reason` field for audit trail:

```json
{
  "reason": "Accidentally archived during cleanup"
}
```

When `reason` is absent, the request body can be empty `{}` or omitted entirely. The `reason` is stored only in the audit event; it does not affect business logic.

### Response: `200 OK`

Returns the restored Curriculum's full representation (same as `GET /api/v1/curricula/{id}`):

```json
{
  "id": 42,
  "gradeSubjectId": 15,
  "programId": 1,
  "gradeLevel": 11,
  "title": "Algebra 10-A",
  "hours": 102,
  "sortOrder": 1,
  "status": "PUBLISHED",
  "version": 4,
  "updatedAt": "2026-07-25T12:00:00"
}
```

### Errors

| HTTP | Error `code` | Error `message` | When |
|---|---|---|---|
| 404 | `NOT_FOUND` | `"Curriculum not found: {id}"` | No curriculum with given id |
| 400 | `CURRICULUM_NOT_DELETED` | `"Curriculum {id} is not deleted"` | Curriculum is already active |
| 404 | `GRADESUBJECT_NOT_FOUND` | `"GradeSubject not found: {id}"` | Parent GradeSubject was deleted |
| 404 | `PROGRAM_NOT_FOUND` | `"Program not found: {id}"` | Parent Program was deleted |
| 409 | `CURRICULUM_RESTORE_CONFLICT` | `"Active curriculum already exists for this grade subject and grade level."` | Partial unique index violation on `(grade_subject_id, grade_level)` |

**All error responses follow the standard format**:
```json
{
  "message": "Active curriculum already exists for this grade subject and grade level.",
  "code": "CURRICULUM_RESTORE_CONFLICT"
}
```

The `code` field is stable and machine-readable — Frontend can rely on it for i18n and logic branching.

### Permission check
`@PreAuthorize("hasAuthority('CURRICULUM_RESTORE')")` — already defined.

---

## Step 5b: Idempotency

**Restore is idempotent**: calling `POST /api/v1/curricula/{id}/restore` on an already-active Curriculum (`isDeleted = false`) does NOT modify data and does NOT emit a duplicate audit event.

**Behaviour**:
- If `isDeleted == false` → return `200 OK` with current state (no changes, no audit)
- If `isDeleted == true` → perform restore, emit `CURRICULUM_RESTORED` audit event

**Rationale**: Idempotency allows:
- Safe retry after network timeout
- Frontend double-click prevention without special handling
- Consistent behaviour with other REST idempotent operations

**Implementation**: The first precondition check (`isDeleted == true`) doubles as the idempotency guard. When `isDeleted` is already `false`, the service returns the current `CurriculumResponse` immediately without calling `restore()` or emitting audit.

---

## Step 6: UX (Admin UI)

- "Restore" button appears only for soft-deleted curricula (list view filter: deleted items)
- Confirmation dialog: *"Restore curriculum «Name»? It will become active with status {originalStatus}."*
- Conflict error: *"Cannot restore — a curriculum for this grade level and subject already exists. Archive the active one first."*
- Success toast: *"Curriculum restored successfully"*

---

## Step 7: Audit

Both `CURRICULUM_RESTORED` and `CURRICULUM_RESTORE_FAILED` event types already exist at `AuditEventType.java:234-235`. Only wiring is needed.

### `CURRICULUM_RESTORED` event payload

| Field | Value | Source |
|---|---|---|
| `curriculumId` | Curriculum ID | `curriculum.id` |
| `programId` | Program ID | `curriculum.gradeSubject.program.id` |
| `gradeSubjectId` | GradeSubject ID | `curriculum.gradeSubject.id` |
| `previousStatus` | Status before restore (same as after) | `curriculum.status.name()` |
| `currentStatus` | Status after restore (identical to previous) | `curriculum.status.name()` |
| `previousDeletedFlag` | `true` | `curriculum.isDeleted` before |
| `currentDeletedFlag` | `false` | `curriculum.isDeleted` after |
| `reason` | Optional user-provided reason | `CurriculumRestoreRequest.reason` |
| `userId` | Restoring user ID | `currentUser.userId()` |
| `timestamp` | ISO-8601 instant | `Instant.now()` |

Implementation uses `AuditDsl.custom(AuditEventType.CURRICULUM_RESTORED, ...)` with a `ContentDetails.restored(...)` detail object. The extended fields are embedded in `ContentDetails` as structured data.

### `CURRICULUM_RESTORE_FAILED` event payload

| Field | Value | Source |
|---|---|---|
| `curriculumId` | Curriculum ID (if found) | `curriculum.id` |
| `errorCode` | Machine-readable error code | e.g. `CURRICULUM_RESTORE_CONFLICT` |
| `errorMessage` | Human-readable error | e.g. "Active curriculum already exists..." |
| `userId` | Attempting user ID | `currentUser.userId()` |
| `timestamp` | ISO-8601 instant | `Instant.now()` |

### Correlation ID
If the Audit Framework supports Correlation ID, it is automatically included by the framework infrastructure — no explicit wiring needed in the restore code.

---

## Step 8: Security

1. **Authorization**: `@PreAuthorize("hasAuthority('CURRICULUM_RESTORE')")` on controller method
2. **Input validation**: Must validate Curriculum ID exists and is soft-deleted
3. **Ownership/scope**: All curricula are system-level; no org-scoped restriction required
4. **Rate limiting**: Standard API rate limits apply

---

## Step 9: Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Unique constraint conflict | High | Return 409 with clear message; user must resolve conflict first |
| Restoring with stale data | Low | Optimistic locking (`@Version`) ensures consistency |
| Concurrent double-restore | Low | DB partial unique index prevents duplicate; optimistic locking prevents race |
| Orphaned children | None | Children were never deleted; no cascade needed |
| Audit compliance gap | Medium | Wire existing `CURRICULUM_RESTORED`/`_FAILED` events before releasing |

---

## Step 10: Implementation Plan

### Tasks

1. **Add `BUSINESS_CONFLICT` → 409 mapping in GlobalExceptionHandler**
   - Add one case to `resolveStatus()` switch so `ConflictException` returns `HttpStatus.CONFLICT`

2. **Create `CurriculumRestoreRequest` DTO**
   - Optional `String reason` field
   - Used as request body for the restore endpoint

3. **CurriculumService.restore(id, request, userId)**
   - Fetch curriculum regardless of `isDeleted` (new repository method or `findById()` bypassing filter)
   - Verify **all 6 preconditions** (in order):
     - Curriculum exists → 404
     - `isDeleted == true` — if `false`, return current state (idempotent) → 200
     - GradeSubject exists and not deleted → 404
     - Program exists and not deleted → 404
     - No active curriculum with same `(grade_subject_id, grade_level)` → early check → 409
   - Call `curriculum.restore(userId)` — clear soft-delete fields
   - Save and flush to DB — partial unique index is final safety net
   - On `DataIntegrityViolationException` → translate to `ConflictException` with `CURRICULUM_RESTORE_CONFLICT`
   - Emit `CURRICULUM_RESTORED` audit event with full payload (reason, IDs, statuses, flags)
   - Return `CurriculumResponse`

4. **CurriculumController.restore(id, request, currentUser)**
   - `POST /api/v1/curricula/{id}/restore`
   - `@PreAuthorize("hasAuthority('CURRICULUM_RESTORE')")`
   - Accept `@RequestBody(required=false) CurriculumRestoreRequest request`
   - Delegate to service

5. **Audit wiring**
   - Use `audit.record().custom(AuditEventType.CURRICULUM_RESTORED, ...)` on success
   - For failure: catch exceptions, emit `CURRICULUM_RESTORE_FAILED` with error context

6. **Tests**
   - Unit: Service restores soft-deleted curriculum, preserves status, rejects active curriculum
   - Idempotency: Calling restore twice returns 200 with no duplicate audit
   - Preconditions: Each precondition failure returns correct error
   - Integration: Full cycle via DB — delete → restore → verify visible in queries
   - Conflict: Create active curriculum with same key → verify 409 with `CURRICULUM_RESTORE_CONFLICT`
   - Authorization: User without `CURRICULUM_RESTORE` → 403

### Batch Restore — NOT implemented in this iteration

Only single restore via `POST /api/curricula/{id}/restore` is implemented.

Batch Restore is deferred to a separate iteration after mass archiving is implemented.

### Estimated scope
- **Modified files**: `GlobalExceptionHandler.java`, `CurriculumService.java`, `CurriculumController.java`
- **New files**: `CurriculumRestoreRequest.java`
- **New tests**: ~3 test files (unit + integration)
- **No DB changes**: All schema changes (partial index, permissions) already deployed
- **No new audit events**: Both `CURRICULUM_RESTORED` and `CURRICULUM_RESTORE_FAILED` already defined

---

## Definition of Done

Iteration 3 is complete when ALL of the following are true:

- [ ] Analysis doc updated with all review changes (this document)
- [ ] `CurriculumService.restore()` implemented
- [ ] REST endpoint `POST /api/curricula/{id}/restore` implemented
- [ ] Permission check `CURRICULUM_RESTORE` enforced
- [ ] Audit wired (`CURRICULUM_RESTORED` / `CURRICULUM_RESTORE_FAILED`)
- [ ] All 6 Restore Preconditions checked with proper error codes
- [ ] 409 Conflict handling with `CURRICULUM_RESTORE_CONFLICT` code
- [ ] Optional `reason` field supported in request
- [ ] Idempotent behaviour (repeat call returns 200, no duplicate audit)
- [ ] Unit tests written (service logic)
- [ ] Integration tests written (DB cycle, conflict, authorization)
- [ ] No DB schema changes
- [ ] Existing business status lifecycle unchanged (no `RESTORED` status)

After DoD is met → Iteration 3 complete → proceed to **Iteration 4 — Program Archive Guard**.
