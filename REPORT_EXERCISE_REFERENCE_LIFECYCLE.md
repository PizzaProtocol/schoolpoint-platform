# REPORT: ExerciseReference Lifecycle & Unified Activity Contract

> **Статусная пометка.** Отчёт отражает состояние на момент первоначального аудита. Утверждения об отсутствии или нереализованности `ExerciseSnapshotV2` относятся к тому моменту; впоследствии V2 реализована. Описание обычного `UNIQUE` для `activity_id` отражает состояние V174; в V210 ограничение заменено partial unique index с условием `WHERE is_deleted = false`. Актуальное состояние реализации и действующие контракты описаны в `docs/ai/exercise-snapshot-cow.md`.

## 1. UNIQUE CONSTRAINT: FACTUAL IMPLEMENTATION

### 1.1 Constraint Type
- **Location**: `V174__create_exercise_references_table.sql` line 19
- **Definition**: `activity_id BIGINT NOT NULL UNIQUE`
- **Mechanism**: Plain SQL UNIQUE constraint (not a partial index, not conditional on `is_deleted`)
- **Entity mapping**: `@Column(name = "activity_id", nullable = false, unique = true)` in `ExerciseReference.java` line 40
- **Index**: `idx_er_activity_id_active` on `activity_id WHERE is_deleted = false` (used only for query filtering, **does not modify** the UNIQUE enforcement)

### 1.2 Soft Delete Behavior
- `markDeleted(userId)` in `ContentBaseEntity` sets `is_deleted = true` and `deleted_at = now()` (line 65-70 of `ContentBaseEntity.java`)
- Repository query `findActiveByActivityId` filters `WHERE is_deleted = false`
- **CRITICAL**: The UNIQUE constraint on `activity_id` is **not** partial — it applies to ALL rows regardless of `is_deleted`
- After `markDeleted()`, the `activity_id` is **NOT freed up** — a new INSERT with the same `activity_id` will violate the UNIQUE constraint

### 1.3 Repeatable Reference Creation
- **Cannot** create a new `ExerciseReference` for the same `Activity` after soft delete of the old one
- Attempting `exerciseReferenceRepository.save(newReference)` after `oldRef.markDeleted()` will throw `DataIntegrityViolationException: could not execute JDBC batch update; SQL unique constraint violated`
- The code in `ActivityCommandService.createExerciseReference()` (line 197-198) does `oldRef.markDeleted(userId)`, then immediately tries `exerciseReferenceRepository.save(reference)` (line 215). This sequence will **fail** in production when an existing reference is present.
- The integration test `stubSnapshotCreation()` mocks `findActiveByActivityId` to return `Optional.empty()`, which hides this bug — it only tests the case where NO reference previously existed.

### 1.4 Risk Assessment
| Scenario | Outcome |
|----------|---------|
| First reference creation (no existing reference) | ✅ Works |
| Exercise change → old reference soft-deleted, new reference created | ❌ **Fails** with `DataIntegrityViolationException` |
| Re-creating reference after manual DB reset | ✅ Works (but not via code path) |
| Soft delete + re-creation in same transaction | ❌ **Fails** — UNIQUE constraint blocks INSERT |

**Conclusion**: The current DB schema **does not** support repeatable `ExerciseReference` creation after soft delete. A new constraint (partial unique index) or code change would be required to allow it. Since the task scope excludes schema changes, this is a **blocking issue** for any workflow that needs to re-attach an exercise to an already-referenced activity.

---

## 2. CURRENT SNAPSHOT V1: COMPLETE CHAIN

### 2.1 V1 Structure
- **File**: `ExerciseSnapshotV1.java` (record, schemaVersion=1)
- **Nested structure**: Subject → Topic → Question → Option (flat under each question)
- **Statistics**: `questionsCount`, `totalPoints`, `averageDifficultyLevel`
- **serialization**: `ExerciseSnapshotFactory.serialize()` uses Jackson `ObjectMapper`

### 2.2 Build Chain
1. `ExerciseSnapshotFactory.buildSnapshot(exercise)` — loads subject, topics, grades, tags, questions with versions, computes stats
2. `ExerciseSnapshotFactory.serialize(snapshot)` — Jackson serialization to JSONB
3. `ExerciseReference` stores: `original_exercise_id`, `activity_id`, `snapshot_schema_version` (=1), `snapshot` (JSONB)
4. `ActivityCommandService.createExerciseReference()` — creates reference, sets `activity.setExerciseReferenceId(reference.getId())`

### 2.3 Reading Chain
1. `ActivityQueryService.enrichWithData()` — checks `activity.getExerciseReferenceId()`
2. If present → `enrichFromSnapshot()`:
   - `exerciseReferenceRepository.findActiveByActivityId(activity.getId())`
   - `objectMapper.readValue(reference.getSnapshot(), ExerciseSnapshotV1.class)`
   - Maps `snapshot.title()`, `snapshot.code()`, `snapshot.stats()`, `snapshot.questions()` → question types
3. If absent → `enrichFromLiveExercise()`:
   - Queries `questionRepository.findByExerciseIdAndIsDeletedFalse(exerciseId)`
   - Reads live `Exercise.title/code` via `exerciseRepository.findByIdAndSchoolId()`

### 2.4 Downstream Consumers
| Consumer | Path Used | Notes |
|----------|-----------|-------|
| `ActivityQueryService.findById/findByLesson` | Auto-selects per activity | Mixed V1/null reference activities |
| `ActivityResponse` DTO | Always includes `exerciseReferenceId` | null if live path |
| Student-facing assignment rendering | Depends on config | Snapshot path: immutable; Live path: current exercise data |
| `LessonReadinessRequirement` | Reads `activity.exerciseId / activity.exerciseReferenceId` | No enforcement of reference presence |
| Audit logging | Records `exerciseReferenceId` when present | Null when live path |

### 2.5 V1 Compatibility Guarantee
- V1 snapshot is **fully self-contained** — all data denormalized (topic names, subject names, option texts, isCorrect)
- Deleting/renaming library entities has **zero effect** on Activity renders using V1 snapshot
- No consumer needs to query live tables when V1 reference exists

---

## 3. V2 SNAPSHOT: MINIMAL CHANGE SCOPE

### 3.1 Required V2 Fields (per spec)
| Field | Location in V1 | V2 Addition |
|-------|---------------|-------------|
| `schemaVersion` | ✅ exists (always 1) | Bump to `2` |
| `Question` → `QuestionSnapshot` | ✅ exists | Add `task` wrapper |
| `Task` | ❌ **missing** in V1 | New `List<TaskSnapshot>` |
| `Task.position` | ❌ missing | Integer position (1-based) |
| `Task.taskType` | ❌ missing | `QuestionType` enum name |
| `Task.content` | ❌ missing | String content |
| `Task.contentJson` | ❌ missing | String contentJson |
| `Task.generalExplanation` | ❌ missing | String generalExplanation |
| `Task.stepByStepSolution` | ❌ missing | String stepByStepSolution |
| `Task.options` | ❌ flat under Question in V1 | Per-Task `List<QuestionOptionSnapshot>` |
| `QuestionOption.id` | ✅ exists in OptionSnapshot | Preserve |
| `QuestionOption.text` | ✅ exists in OptionSnapshot | Preserve |
| `QuestionOption.isCorrect` | ✅ exists in OptionSnapshot | Preserve |
| `QuestionOption.orderNumber` | ✅ exists in OptionSnapshot | Preserve |

### 3.2 V2 Record Structure (proposed)
```java
public record ExerciseSnapshotV2(
    int schemaVersion,  // = 2
    // ... same V1 fields ...
    List<TaskSnapshot> tasks  // NEW: full task array
) {
    public record TaskSnapshot(
        int position,
        String taskType,    // e.g. "SINGLE_CHOICE"
        String content,
        String contentJson,
        String generalExplanation,
        String stepByStepSolution,
        List<QuestionOptionSnapshot> options
    ) {
        public record QuestionOptionSnapshot(
            UUID id,
            String text,
            boolean isCorrect,
            int orderNumber
        ) {}
    }
}
```

### 3.3 Deserialization Switch
- **Key**: `snapshotSchemaVersion` column in `ExerciseReference` (currently always 1)
- **Logic in `ActivityQueryService.enrichFromSnapshot()`**:
  ```java
  int version = reference.getSnapshotSchemaVersion();
  if (version == 1) {
      snapshot = objectMapper.readValue(..., ExerciseSnapshotV1.class);
  } else if (version == 2) {
      snapshot = objectMapper.readValue(..., ExerciseSnapshotV2.class);
  } else {
      throw new IllegalArgumentException("Unknown snapshot schema version: " + version);
  }
  ```
- **V1 backward compatibility**: Read V1 snapshots unchanged; V2 snapshots not readable by V1 consumers (expected — different structure)
- **Forward compatibility**: New V2 snapshots stored; old V1 snapshots still readable

### 3.4 Files Requiring Changes (for V2)
| File | Change Type |
|------|-------------|
| `ExerciseSnapshotV1.java` | Add `CURRENT_VERSION = 1` (already exists); **DO NOT modify** (V1 must stay as-is) |
| `ExerciseSnapshotV2.java` | **NEW** — new record with `schemaVersion=2` and `List<TaskSnapshot>` |
| `ExerciseSnapshotFactory.java` | Add `buildSnapshotV2(Exercise)` method; update `serialize()` to handle both versions |
| `ExerciseReference.java` | Add `snapshotSchemaVersion` update logic (already has column; may need to set to 2 when creating V2) |
| `ActivityQueryService.java` | Update `enrichFromSnapshot()` to check `snapshotSchemaVersion` and dispatch to V1/V2 reader |
| `ExerciseCommandService.java` | Update `createExerciseReference()` to use V2 snapshot when appropriate |
| `ActivityResponse.java` | May need additional fields if V2 details exposed to API (optional) |

### 3.5 What Must NOT Change (per task constraints)
- ❌ Do NOT modify `ExerciseSnapshotV1` (V1 must stay backward-compatible)
- ❌ Do NOT change `ProgramDraftFactory` (out of scope)
- ❌ Do NOT create migrations (out of scope)
- ❌ Do NOT add tests (out of scope)

---

## 4. QUESTIONENTITY.addDraftCopyOf() COMPLETENESS CHECK

### 4.1 Current Behavior
`QuestionEntity.addDraftCopyOf(QuestionVersionEntity sourceVersion)` (line 239-246):
1. Calls `sourceVersion.copyAsDraft(this, nextVersionNumber())` 
2. Adds the new draft version to `this.versions`

### 4.2 `QuestionVersionEntity.copyAsDraft()` (line 176-191)
Creates a new `QuestionVersionEntity` via constructor, then:
- `draft.contentJson = this.contentJson;` — copies content JSON
- `draft.tasks.clear();` — clears tasks
- `draft.copyTasksFrom(this);` — copies all tasks from source (line 201-221 in `QuestionVersionEntity`)

### 4.3 `copyTasksFrom()` (line 201-221)
For each source task:
- `TaskEntity newTask = new TaskEntity(this, sourceTask);` — **independent copy** with new UUID
- `newTask.copyOptionsFrom(sourceTask);` — copies options independently

### 4.4 `copyOptionsFrom()` (line 383-412 in TaskEntity)
For each source option:
- `new QuestionOptionEntity(this, sourceOption.getText(), sourceOption.isCorrect(), sourceOption.getOrderNumber());` — **new independent option**

### 4.5 What IS Copied (verified)
- ✅ Question version number
- ✅ Title, questionText, explanation
- ✅ QuestionType, difficultyLevel, points
- ✅ SubjectId, topicId, chapterId
- ✅ Status (set to DRAFT)
- ✅ contentJson
- ✅ All Tasks with their positions, taskType, content, contentJson, generalExplanation, stepByStepSolution
- ✅ All QuestionOptions with text, isCorrect, orderNumber (independent copies, new UUIDs)
- ✅ Tags (copied via `copyTagsFrom`)

### 4.6 What IS NOT Copied (gap)
- ❌ **Exercise association** — `QuestionEntity.exercise` field is NOT copied. The new question gets a new exercise via `changeExercise()` in `ProgramDraftFactory.copyQuestions()`.
- ❌ **Question-level metadata** like `snapshotId`, `publishedVersion` — these are program-level, not question-level.

### 4.6.1 Critical Gap for CoW
When `ProgramDraftFactory.copyQuestions()` runs (line 139-176), it:
1. Gets `sourceExerciseId = sourceActivity.getExerciseId()` — **currently null** in CoW scenario
2. Finds source questions by `questionRepository.findByExerciseIdAndIsDeletedFalse(sourceExerciseId)`
3. For each source question, calls `copiedQuestion.changeExercise(targetExercise)` — assigns the **new** target exercise
4. Calls `copiedQuestion.addDraftCopyOf(sourceVersion)` — copies the version with all tasks/options

**Result**: Tasks and Options ARE copied independently (new UUIDs), but the question remains linked to the **target** exercise via `changeExercise()`. This is correct for CoW — each draft question gets its own exercise.

**Conclusion**: `addDraftCopyOf()` **does copy all necessary entities** (tasks, options, content) independently. The only gap is the exercise association, which is handled separately by `ProgramDraftFactory.copyQuestions()` calling `changeExercise()`.

---

## 5. CoW IMPLEMENTATION PLAN (Precise Order)

### 5.1 Required Operations (in order)
Based on the evidence, the correct CoW sequence for Activity + Exercise is:

1. **Create new Exercise** (or copy existing exercise with new ID)
   - `exercisePersistencePort.save(newExercise)` — persist with new ID
   - Increment `usageCount` on new exercise (or set to 1 if new)

2. **Copy Questions/Versions/Tasks/Options** from source exercise to new exercise
   - `ProgramDraftFactory.copyQuestions()` already has the logic:
     - Find source questions by `sourceExerciseId`
     - For each: `copiedQuestion.changeExercise(targetExercise)` 
     - `copiedQuestion.addDraftCopyOf(sourceVersion)` — copies version with tasks/options
   - **Note**: This already exists but requires `sourceExerciseId` to be set

3. **Set `exerciseId` on new Activity**
   - `activity.setExerciseId(newExerciseId)` — after exercise is ready

4. **Create `ExerciseReference` with V2 snapshot**
   - Soft-delete any existing reference: `exerciseReferenceRepository.findActiveByActivityId(activity.getId()).ifPresent(oldRef -> oldRef.markDeleted(userId))`
   - Load exercise with questions: `exercisePersistencePort.findByIdAndSchoolIdWithQuestions(exerciseId, schoolId)`
   - `ExerciseSnapshotV2 snapshot = exerciseSnapshotFactory.buildSnapshotV2(exercise)` — **NEW method**
   - `String snapshotJson = exerciseSnapshotFactory.serialize(snapshot)`
   - `new ExerciseReference(exerciseId, activity.getId(), 2, snapshotJson, userId)`
   - `exerciseReferenceRepository.save(reference)`
   - `activity.setExerciseReferenceId(reference.getId())`

5. **Update `usageCount`**
   - `exerciseCommandService.incrementUsageCount(newExerciseId)` — on the new exercise
   - `exerciseCommandService.decrementUsageCountBestEffort(oldExerciseId)` — on source (if applicable)

6. **Save Activity**
   - `activityPersistenceService.save(activity)` — persists with `exerciseId` and `exerciseReferenceId` set

### 5.2 Transaction Boundaries
- `ProgramService.createDraft()` is `@Transactional`
- `ProgramDraftFactory.createDraft()` is `@Transactional`
- The full CoW sequence (1-6) should execute in **one transaction** to ensure atomicity:
  - If any step fails, entire draft creation rolls back
  - This prevents partial state: Activity with `exerciseId` but no `ExerciseReference`, or reference created but usageCount not updated

### 5.3 Reuse Existing Methods
| Method | Reusable? | Notes |
|--------|-----------|-------|
| `ActivityCommandService.createExerciseReference()` | ✅ Yes (with V2 adaptation) | Currently builds V1; adapt to V2 |
| `ExerciseSnapshotFactory.buildSnapshot()` | ✅ Yes | Keep for V1; add `buildSnapshotV2()` |
| `ExerciseSnapshotFactory.serialize()` | ✅ Yes | Already uses Jackson; works for any POJO |
| `ExerciseReferenceRepository.findActiveByActivityId()` | ✅ Yes | Used for soft-delete |
| `ExerciseCommandService.incrementUsageCount()` | ✅ Yes | Already exists |
| `QuestionEntity.addDraftCopyOf()` | ✅ Yes | Already copies tasks/options independently |
| `QuestionVersionEntity.copyAsDraft()` | ✅ Yes | Already exists |

### 5.4 Methods Requiring Changes
| Method | Change Needed |
|--------|--------------|
| `ExerciseSnapshotFactory.buildSnapshotV2()` | **NEW** — build V2 record with `List<TaskSnapshot>` including position, taskType, content, contentJson, generalExplanation, stepByStepSolution, per-task options |
| `ExerciseSnapshotFactory.serialize()` | **Adapt** — may need version check before serialization, or use polymorphic serialization |
| `ActivityQueryService.enrichFromSnapshot()` | **Adapt** — check `snapshotSchemaVersion` and dispatch to V1 or V2 deserializer |
| `ProgramDraftFactory.copyActivities()` | **MODIFY** — add exercise creation, reference creation, usageCount update (currently missing) |
| `ActivityCommandService.createExerciseReference()` | **Adapt** — accept schemaVersion parameter or always use V2 when creating in CoW context |

### 5.5 Atomicity Guarantee
- All 6 steps must be in one `@Transactional` method
- If step 4 (reference creation) fails due to UNIQUE constraint (see Part 1), the entire transaction rolls back
- **Workaround**: Before creating reference, ensure no active reference exists for the activity (or soft-delete old one and handle constraint violation gracefully)

---

## 6. REMAINING RISKS & UNRESOLVED ISSUES

| Risk | Severity | Mitigation |
|------|----------|------------|
| **UNIQUE constraint blocks repeatable reference creation** (Part 1) | **HIGH** | Cannot create new reference for same Activity after soft delete. Requires either: (a) partial unique index `WHERE is_deleted = false` (DB change out of scope), or (b) code to hard-delete old reference instead of soft-delete (data loss risk). |
| **V2 snapshot not yet implemented** (Part 2) | **HIGH** | `ExerciseSnapshotV2` record and factory method do not exist. Must be created before CoW can use V2 snapshots. |
| **CoW `ProgramDraftFactory` currently lacks exercise/reference handling** | **HIGH** | Current `copyActivities()` copies Activity without `exerciseId` and without creating reference. Must add the full 6-step sequence. |
| **Exercise change + reference recreation sequence** | **MEDIUM** | When exercise is changed via `update/patch`, `createExerciseReference()` soft-deletes old then tries new — this will fail with UNIQUE constraint if a reference already exists. Needs code fix (hard delete or partial index). |
| **Student-facing rendering for V2 snapshots** | **MEDIUM** | No consumer currently reads V2 snapshots; must ensure frontend/rendering layer can handle the new structure. |
| **Unknown schema version handling** | **LOW** | Deserialization logic must handle versions ≠ 1 and ≠ 2 gracefully (throw informative error, not silent failure). |

---

## 7. VERDICT: CAN CoW BE IMPLEMENTED NOW?

**NO — two technical blockers must be resolved first:**

### Blocker 1: UNIQUE Constraint (Part 1)
- The `activity_id UNIQUE` constraint is **plain**, not partial on `is_deleted = false`
- After `markDeleted()`, creating a new `ExerciseReference` for the same `Activity` throws `DataIntegrityViolationException`
- **Fix required**: Either (a) create partial unique index `CREATE UNIQUE INDEX uq_er_activity_id_active ON exercise_references(activity_id) WHERE is_deleted = false;` (DB migration, out of scope per task constraints), OR (b) change code to hard-delete old reference instead of soft-delete (affects invariants). 
- **Without this fix**, any CoW that creates a new reference after a previous one exists will crash.

### Blocker 2: V2 Snapshot (Part 2)
- `ExerciseSnapshotV2` record does not exist
- `ExerciseSnapshotFactory.buildSnapshotV2()` does not exist
- `ActivityQueryService.enrichFromSnapshot()` currently only reads V1
- **Fix required**: Create V2 record + factory method + deserialization switch before CoW can populate `exerciseReferenceId` with V2 snapshots.

### What Works Today (without changes)
- CoW can set `activity.exerciseId = newExerciseId` and increment `usageCount`
- Activity will fall back to **live path** in `ActivityQueryService` (since no reference exists)
- Questions are copied via `addDraftCopyOf()` (tasks/options are independent copies)
- **But**: No immutable snapshot is created; activity rendering depends on live exercise data being present and unchanged.

### Conclusion
**CoW cannot be fully implemented without addressing both blockers.** The investigation has identified the exact code and schema changes needed:

1. **DB-level**: Partial unique index on `exercise_references(activity_id) WHERE is_deleted = false` — or code change to hard-delete
2. **Code-level**: 
   - `ExerciseSnapshotV2` record + `ExerciseSnapshotFactory.buildSnapshotV2()`
   - `ActivityQueryService.enrichFromSnapshot()` version dispatch
   - `ProgramDraftFactory.copyActivities()` full CoW sequence (exercise creation → reference → usageCount)

Once these are resolved, CoW will produce Activities with independent Exercises, V2 snapshots, and proper `exerciseReferenceId` linkage — matching the agreed architectural contract.

---
**Report generated**: Mon Nov 16 2026  
**Status**: BLOCKED — awaiting resolution of UNIQUE constraint and V2 snapshot implementation