# Iteration 4 — Program Archive Guard Analysis

## Step 1: Current Model Investigation

### Program entity anatomy

`Program extends ContentBaseEntity` — has `isDeleted`/`deletedAt` soft delete but **no status field**. Unlike `Curriculum` (which has DRAFT/PUBLISHED/ARCHIVED), `Program` lacks a lifecycle status:

| Entity | Status enum | Has archive method? | Soft delete? |
|---|---|---|---|
| Curriculum | `DRAFT`, `PUBLISHED`, `ARCHIVED` | `archive(userId)` changes status to ARCHIVED | Separate `markDeleted` |
| Program | **none** | `archive(userId)` = `unpublish(userId)` only | Separate `markDeleted` |

**Critical finding**: `ProgramService.archive()` currently does NOT archive. It only calls `program.unpublish(userId)` which clears `publishedVersion` and `snapshotId`. The Program remains fully active. There is NO `isArchived` flag, no status change, no soft delete. The current "archive" is semantically an "unpublish".

### Existing Controller endpoint

```
POST /api/v1/programs/{id}/archive
@PreAuthorize("hasAuthority('PROGRAM_DEACTIVATE')")
```

### Repository

`EducationProgramRepository` exposes only `findByIdAndIsDeletedFalse(id)` — no queries for archived/active state (because no such state exists).

### Existing permissions

| Permission | Used for |
|---|---|
| `PROGRAM_VIEW` | Search, get by ID |
| `PROGRAM_CREATE` | Create |
| `PROGRAM_EDIT` | Update |
| `PROGRAM_DELETE` | Soft delete |
| `PROGRAM_ACTIVATE` | Publish |
| `PROGRAM_DEACTIVATE` | Archive (currently = unpublish) |

---

## Step 2: All Dependencies on Program

### Direct dependency tree

```
Program
 ┣━ EducationSystemEntity (parent, @ManyToOne)
 ┣━ GradeSubject (child, @ManyToOne — nullable! no optional=false)
 ┃   ┣━ Curriculum (child via @OneToMany, cascade ALL)
 ┃   ┃   ┣━ Topic
 ┃   ┃   ┃   ┗━ Lesson
 ┃   ┃   ┃       ┗━ Activity
 ┃   ┗━ (publishedVersion, snapshotId)
 ┣━ CMF ContentType.PROGRAM (content items may link to Program)
 ┗━ Audit ResourceType.PROGRAM
```

### Dependency analysis table

| Dependency | Type | Mandatory? | Has soft delete? | Blocks archiving? |
|---|---|---|---|---|
| `GradeSubject` with `program_id = Program.id` | JPA `@ManyToOne` | **No** (nullable) | Yes (isDeleted) | YES — active GradeSubject references this Program |
| `Curriculum` via GradeSubject → Curriculum | Transitive | No | Yes (isDeleted) | YES — active Curriculum exists under this Program's hierarchy |
| `Topic / Lesson / Activity` via full hierarchy | Transitive | No | Yes (isDeleted) | Indirectly — only if parent Curriculum is active |
| `CMF content` with `ContentType.PROGRAM` | CMF enum reference | No | N/A (CMF has its own lifecycle) | Should check |
| `Draft` for Program or child entities | Draft system | No | Yes (isDeleted) | Should check |
| `EducationSystemEntity` (parent) | `@ManyToOne` to Program | Yes | No | **Not a blocker** — parent existence doesn't block child archiving |
| Audit references | Loose (event records) | No | N/A | Not a blocker |
| Permission assignments | RBAC | No | N/A | Not a blocker |

### Key architectural observations

1. **`GradeSubject.program` is nullable** — GradeSubject can exist without a Program. But when a Program is archived/deleted, GradeSubjects referencing it become orphans.
2. **No cascade from Program to GradeSubject** in JPA — `Program` has no `@OneToMany` to `GradeSubject`. The relationship is unidirectional from child to parent.
3. **Soft delete is per-entity** — deleting a Program does NOT cascade to GradeSubject or Curriculum. Children remain `isDeleted = false` but become inaccessible via queries that filter by `isDeleted = false` and join through the hierarchy.
4. **Current "archive" is a no-op** — only clears publishedVersion. No behavioral change.

---

## Step 3: Business Rules

### Question-by-question analysis

#### Q1: Can Program be archived if at least one active Curriculum exists?

**Decision: NO — BLOCK.**

Rationale: An active Curriculum represents a real educational plan currently in use. Archiving its parent Program would break the conceptual hierarchy without warning. The Curriculum would still function (no FK cascade), but users would lose the ability to navigate Program → GradeSubject → Curriculum, and the Program-level context would be lost.

#### Q2: Can Program be archived if at least one published Curriculum exists?

**Decision: NO — BLOCK.**

Rationale: Published Curriculum means the educational content is in active use by teachers and students. Archiving the parent Program would undermine the trust in the published content. Published Curricula must have a complete, navigable parent hierarchy.

#### Q3: Can Program be archived if Drafts exist?

**Decision: YES — ALLOW with warning.**

Rationale: Drafts are in-progress work. The Draft's `content_type`/`content_id` references specific entities (Curriculum, Topic, etc.), not Program directly. Archiving Program doesn't delete the Draft. However, the Draft may become stale (its parent Program no longer active). A warning in the audit log is sufficient.

#### Q4: Can Program be archived if active GradeSubjects exist?

**Decision: NO — BLOCK.**

Rationale: GradeSubject is the immediate child of Program. An active GradeSubject (isDeleted=false) referencing the Program means the Program is actively used in the educational structure. Allowing archive would orphan the GradeSubject — it would still exist but lose its Program context.

#### Q5: Can Program be archived if it is used by schools?

**Decision: Program is not directly assigned to schools.** Schools are assigned EducationSystem, not Program directly. Program is linked via EducationSystem → Program → GradeSubject. Not a direct blocker.

#### Q6: Can Program be archived if it is used by users?

**Decision: Not applicable.** Users don't have direct Program assignments. Users interact with Curriculum and GradeSubject through their school context. Not a direct blocker.

#### Q7: Can Program be archived if it is assigned to an EducationSystem?

**Decision: YES — ALLOW.**

Rationale: `education_system_id` is a parent reference, not a usage dependency. An EducationSystem can have many Programs. Archiving one Program doesn't affect the EducationSystem or other Programs under it. The EducationSystem FK is informational.

### Consolidated rule

| Condition | Blocks archive? | Error code |
|---|---|---|
| Program not found | N/A | `NOT_FOUND` |
| Program already soft-deleted | YES | `PROGRAM_ALREADY_DELETED` |
| Program has active GradeSubject(s) (`isDeleted=false`) | **YES** | `PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS` |
| Program has active Curriculum via GradeSubject | **YES** | `PROGRAM_HAS_ACTIVE_CURRICULA` |
| Program has published Curriculum via GradeSubject | **YES** | `PROGRAM_HAS_PUBLISHED_CURRICULA` |
| Drafts exist for child entities | No (warning only) | — |
| EducationSystem parent exists | No | — |

---

## Step 4: Strategy Comparison

### Option A: Full Block — Allow archiving only when NO dependencies exist

| Aspect | Assessment |
|---|---|
| **Advantages** | Maximum safety. No orphaned data. Business invariants fully protected. Simple to understand. |
| **Disadvantages** | Users may be frustrated if they need to manually clean up all GradeSubjects and Curricula before archiving. May be too restrictive for large programs. |
| **User impact** | Must delete or reassign all GradeSubjects first. Requires manual cascading cleanup. |
| **Maintenance** | Low — simple precondition checks. |
| **Risk** | Low — safest option. |

### Option B: Cascade Archive — Archiving Program also archives all dependent entities

| Aspect | Assessment |
|---|---|
| **Advantages** | One-click archive. No orphaned data. Clean UX. |
| **Disadvantages** | Mass data loss risk. Users may accidentally archive a large hierarchy. Long-running transaction. Difficult to implement atomic cascade across aggregate boundaries. |
| **User impact** | Everything disappears at once. May cause panic if accidental. |
| **Maintenance** | High — complex cascade logic, need to handle partial failures. |
| **Risk** | High — irreversible mass data loss. Violates aggregate boundaries (Program and GradeSubject/Curriculum are separate aggregates). |

### Option C: Warning + Confirmation — Allow archiving with dependencies, but warn user

| Aspect | Assessment |
|---|---|
| **Advantages** | Flexible. Users can choose to archive despite warnings. |
| **Disadvantages** | Creates orphaned data. Business invariants can be violated. Users may ignore warnings and create problems. Restoring the Program later won't restore context (if GradeSubjects were deleted in the meantime). |
| **User impact** | May see warning fatigue. Eventually ignore warnings. |
| **Maintenance** | Medium — need to handle orphans consistently. |
| **Risk** | High — business data integrity depends on user discipline. |

### Decision: **Option A — Full Block**

**Rationale**:
1. Program is a root aggregate in DDD terms. Archiving a root aggregate while dependent aggregates are active violates aggregate consistency.
2. Option B (cascade) violates aggregate boundaries — Program, GradeSubject, and Curriculum are separate aggregates. Cascade should not cross aggregate boundaries.
3. Option C (warning) undermines the Archive Guard's purpose — if the guard allows violation, it's not a guard.
4. The restore feature (Iteration 3) adds safety: users can soft-delete GradeSubjects/Curricula, archive the Program, and later restore. This provides a controlled workflow without data loss.
5. For users needing to archive a large Program, the workflow is: (a) deactivate GradeSubjects/Curricula individually, (b) archive Program. This is deliberate and traceable.

---

## Step 5: Preconditions

**Archive must be blocked if ANY precondition fails.**

| # | Precondition | Check | Failure response |
|---|---|---|---|
| 1 | Program exists | `programRepository.findById(id)` — regardless of isDeleted | 404 `NOT_FOUND` |
| 2 | Program is not soft-deleted | `program.isDeleted() == false` | 400 `PROGRAM_ALREADY_DELETED` |
| 3 | User has permission | `@PreAuthorize("PROGRAM_DEACTIVATE")` | 403 `FORBIDDEN` |
| 4 | No active GradeSubjects | `gradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(programId)` returns false | 409 `PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS` |
| 5 | No active Curricula under Program | Query: count Curricula with `isDeleted=false` joined via GradeSubject where `gradeSubject.programId = programId` and `gradeSubject.isDeleted = false` | 409 `PROGRAM_HAS_ACTIVE_CURRICULA` |
| 6 | No published Curricula under Program | Same as #5 but with `curriculum.status = 'PUBLISHED'` | 409 `PROGRAM_HAS_PUBLISHED_CURRICULA` |

### Note on precondition scope

Preconditions #4, #5, #6 are hierarchical:
- #4 alone covers immediate active children
- #5 covers the full active hierarchy (GradeSubject + Curriculum)
- #6 covers the most restrictive case (published content)

**Implementation**: Only #4 + #6 need to be checked explicitly. #5 is implied by #6 (published curricula are a subset of active curricula) and by #4 (active curricula require active GradeSubjects). The minimal check set: **#4 + #6** covers all three.

### After archive succeeds

1. `program.unpublish(userId)` — clear `publishedVersion`, `snapshotId`
2. `program.markDeleted(userId)` — set `isDeleted = true`, `deletedAt = now()` — **THIS IS NEW BEHAVIOR** compared to the current no-op archive
3. Emit `PROGRAM_ARCHIVED` audit event

---

## Step 6: API Design

### Existing endpoint (to be modified)

```
POST /api/v1/programs/{id}/archive
@PreAuthorize("hasAuthority('PROGRAM_DEACTIVATE')")
```

No new endpoint needed. The existing `POST /{id}/archive` endpoint is enhanced with precondition checks.

### Request

No body required. Optionally:

```json
{
  "reason": "End of academic year 2025-2026"
}
```

### Response: `200 OK`

```json
{
  "id": 42,
  "title": "Basic School Program",
  "isDeleted": true,
  "deletedAt": "2026-07-25T12:00:00"
}
```

### Errors

| HTTP | Code | Message |
|---|---|---|
| 404 | `NOT_FOUND` | `"Program not found: {id}"` |
| 400 | `PROGRAM_ALREADY_DELETED` | `"Program {id} is already deleted"` |
| 409 | `PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS` | `"Cannot archive: program has {count} active grade subject(s). Remove or delete them first."` |
| 409 | `PROGRAM_HAS_PUBLISHED_CURRICULA` | `"Cannot archive: program has {count} published curriculum(-a). Archive or delete them first."` |

Frontend uses `code` field for stable i18n.

---

## Step 7: Audit Events

### New event semantics

`PROGRAM_ARCHIVED` and `PROGRAM_ARCHIVE_FAILED` already exist in `AuditEventType.java` (lines 222-223). Only wiring is needed.

### `PROGRAM_ARCHIVED` payload

| Field | Source |
|---|---|
| `programId` | `program.id` |
| `title` | `program.title` |
| `educationSystemId` | `program.educationSystem.id` |
| `activeGradeSubjectCount` | Count of GradeSubjects blocked the archive |
| `publishedCurriculumCount` | Count of published Curricula blocked the archive |
| `reason` | Optional user-provided reason |
| `userId` | Current user |
| `timestamp` | `Instant.now()` |

### `PROGRAM_ARCHIVE_FAILED` payload

| Field | Source |
|---|---|
| `programId` | `program.id` |
| `errorCode` | e.g. `PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS` |
| `errorMessage` | Human-readable message |
| `blockingGradeSubjectCount` | Count (if applicable) |
| `blockingPublishedCurriculumCount` | Count (if applicable) |
| `userId` | Current user |
| `timestamp` | `Instant.now()` |

---

## Step 8: Security

### Roles that can archive Program

| Role | Can archive? | Rationale |
|---|---|---|
| `SYSTEM_ADMIN` | **YES** | Full system access. Trusted to manage lifecycle. |
| `CONTENT_MANAGER` | **YES** with `PROGRAM_DEACTIVATE` permission | Responsible for educational content lifecycle. |
| `SCHOOL_ADMIN` | **NO** | Program is cross-school, not school-scoped. |
| `TEACHER` | **NO** | Teachers interact with Curriculum, not Program. |

### Permission check

`@PreAuthorize("hasAuthority('PROGRAM_DEACTIVATE')")` — already exists on the current archive endpoint.

No new permissions needed. The existing `PROGRAM_DEACTIVATE` permission covers this.

### Additional security considerations

1. **Precondition bypass**: Even with permission, preconditions block archive if active dependencies exist.
2. **Audit trail**: Archive is always audited with full context.
3. **No bulk archive**: No batch endpoint — each Program must be archived individually.

---

## Step 9: Architectural Risks

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| 1 | **Loss of access to Curriculum** after archive | Medium | Program archive does NOT cascade. GradeSubject/Curriculum remain accessible via direct search. Only the Program→GradeSubject navigation path is lost. Restore (Iteration 3) can reverse if needed. |
| 2 | **Referential integrity violation** | Low | No FK cascade. `grade_subject.program_id` will point to a soft-deleted Program. This is valid — the FK is not enforced (no `ON DELETE CASCADE`). Queries filter by `isDeleted=false` so the archived Program won't appear in active queries. |
| 3 | **Restore conflict** | Low | If a Program is archived (soft-deleted) and a new Program with the same name is created, restoring the old one creates a naming collision. Mitigation: no unique constraint on Program name alone. No conflict. |
| 4 | **Impact on schools** | Low | Programs are not directly assigned to schools. Schools use EducationSystem. Archiving a Program doesn't affect school operations. |
| 5 | **Impact on users** | Medium | Users working with GradeSubject/Curriculum under an archived Program lose the Program context in navigation. Mitigation: clear error message and precondition check prevents accidental archive. |
| 6 | **Impact on import** | Low | Educational system imports may reference Programs by external ID. Archived Programs remain in the database (soft delete). Import can check `isDeleted` and skip archived records. |
| 7 | **Concurrent archive + create** | Low | If a user tries to archive while another creates a GradeSubject, the precondition check may pass but the FK is inserted before the archive saves. Mitigation: pessimistic lock on Program row (`@Version` optimistic locking), validate within the same transaction. |
| 8 | **Performance of precondition queries** | Low | Count queries on GradeSubject/Curriculum with proper indexes (`idx_grade_subject_program_id`, `idx_curriculum_grade_subject_id`) are fast. |

---

## Step 10: Implementation Plan

### Changes required

| File | Change type | Description |
|---|---|---|
| `ProgramService.java` | **Modify** | `archive()` — add 6 preconditions, change from `unpublish` only to full `unpublish + markDeleted`, wire audit |
| `ProgramController.java` | **No change** | Endpoint exists and works. Only permission check stays unchanged. |
| `EducationProgramRepository.java` | **Minor add** | No new queries needed (existing `findByIdAndIsDeletedFalse` works for precondition #1) |
| `EducationGradeSubjectRepository.java` | **Add query** | `existsByProgramIdAndIsDeletedFalse(Long programId)` — for precondition #4 |
| `EducationCurriculumRepository.java` | **Add query** | `countPublishedByProgramId(Long programId)` — count curricula with `status = 'PUBLISHED'` joined via GradeSubject for precondition #6 |
| `GlobalExceptionHandler.java` | **No change** | `ConflictException` already mapped to 409 via `BUSINESS_CONFLICT` code (fixed in Iteration 3) |
| Audit wiring | **Wire** | `PROGRAM_ARCHIVED` / `PROGRAM_ARCHIVE_FAILED` events already exist, just need to be used |
| `ProgramArchiveRequest.java` | **New** | Optional reason DTO (same pattern as CurriculumRestoreRequest) |

### Step-by-step tasks

1. **Add queries to repositories**
   - `EducationGradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(programId)`
   - `EducationCurriculumRepository.countByProgramIdAndStatusAndIsDeletedFalse(programId, CurriculumStatus.PUBLISHED)`

2. **Modify `ProgramService.archive()`**
   - Fetch program by ID (find regardless of isDeleted)
   - Check: program exists → 404
   - Check: program not already soft-deleted → 400
   - Check: no active GradeSubjects → 409 `PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS`
   - Check: no published Curricula → 409 `PROGRAM_HAS_PUBLISHED_CURRICULA`
   - Call `program.unpublish(userId)` — clear published version
   - Call `program.markDeleted(userId)` — soft delete (NEW behavior)
   - Save
   - Emit `PROGRAM_ARCHIVED` audit event
   - Return `ProgramResponse`

3. **Update audit**
   - On success: `PROGRAM_ARCHIVED` with full context
   - On failure: `PROGRAM_ARCHIVE_FAILED` with error code

4. **Update `ProgramResponse` if needed**
   - Current response doesn't include `isDeleted`/`deletedAt`. May want to add them for clarity on archive response, or the existing fields are sufficient (frontend knows from 200 OK).

5. **Add optional reason handling**
   - Same pattern as `CurriculumRestoreRequest` — optional `String reason`
   - Stored in audit event, not in business data

6. **Tests**
   - **Unit**: Mock repository for all precondition paths
   - **Integration**: Full cycle — create Program → add GradeSubject → try archive → 409 → delete GradeSubject → archive succeeds
   - **Edge cases**: already deleted Program, concurrent dependency creation

### What does NOT change

- **No DB schema changes** — all columns exist (`is_deleted`, `deleted_at`)
- **No new permissions** — `PROGRAM_DEACTIVATE` already exists
- **No new audit events** — `PROGRAM_ARCHIVED` and `PROGRAM_ARCHIVE_FAILED` already defined
- **No new API endpoints** — existing `/api/v1/programs/{id}/archive` is enhanced
- **No status enum** — Program remains stateless, uses `isDeleted` as the archive indicator
- **No cascade** — GradeSubject/Curriculum children are NOT modified

---

## Definition of Done

- [ ] All 10 steps completed in this analysis document
- [ ] All Program dependencies investigated and documented (Step 2)
- [ ] Business rules defined with clear yes/no for each case (Step 3)
- [ ] Strategy chosen and justified — Option A Full Block (Step 4)
- [ ] Full precondition list defined (Step 5)
- [ ] API design reviewed and approved (Step 6)
- [ ] Audit events specified (Step 7)
- [ ] Security — roles and permissions (Step 8)
- [ ] Risks assessed and mitigated (Step 9)
- [ ] Implementation plan ready with task breakdown (Step 10)

After DoD → proceed to implementation.
