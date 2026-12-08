# Audit Report: ExerciseSnapshotV1 and ExerciseSnapshotV2 Identifiers

**Date**: 2025-11-17  
**Scope**: Complete structural audit of Snapshot V1/V2, identifier types, sources, and JSON serialization  
**Method**: Source code inspection (no execution, no modifications)

> **Status note on identifiers.** Statements in this report that Question, Task and Option identifiers are `UUID` match the current Java declarations and remain valid. References to V1 as the legacy flat structure and to earlier snapshot states are historical descriptions, not a replacement for current contracts. The note about `serialize(snapshot)` in §8 reflects the audit-time state; the current path uses `serializeV2`, as recorded in `docs/ai/exercise-snapshot-cow.md`. Current consolidated contracts: `docs/ai/exercise-snapshot-cow.md`.

---

## 1. Complete Structure Overview

### 1.1 ExerciseSnapshotV1 (Legacy Flat Structure)

**File**: `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV1.java`  
**Schema Version**: `1` (`ExerciseSnapshotV1.CURRENT_VERSION`)

```java
public record ExerciseSnapshotV1(
    int schemaVersion,                    // = 1
    Long exerciseId,                      // Exercise PK (Long)
    String code,                          // Exercise.code
    String title,                         // Exercise.title
    String description,                   // Exercise.description
    String exerciseType,                  // Exercise.exerciseType.name()
    String status,                        // Exercise.status.name()
    Integer basePoints,                   // Exercise.basePoints
    Integer estimatedTimeMinutes,         // Exercise.estimatedTimeMinutes
    String purpose,                       // Exercise.purpose
    String language,                      // Exercise.language
    String visibilityScope,               // Exercise.visibilityScope.name()
    SubjectSnapshot subject,              // denormalized
    List<TopicSnapshot> topics,           // denormalized
    List<Long> gradeIds,                  // exercise_grade links
    List<UUID> tagIds,                    // exercise_tag links
    List<QuestionSnapshot> questions,     // FLAT questions
    StatsSnapshot stats                   // pre-computed
)
```

**Nested Records**:

| Record | Fields | Source |
|--------|--------|--------|
| `SubjectSnapshot` | `id: Long`, `name: String` | `SubjectEntity` |
| `TopicSnapshot` | `id: Long`, `name: String` | `Topic` (education dictionary) |
| `QuestionSnapshot` | `id: UUID`, `title: String`, `questionText: String`, `explanation: String`, `questionType: String`, `difficultyLevel: Integer`, `points: Integer`, `options: List<OptionSnapshot>`, `contentJson: String` | `QuestionEntity.id`, `QuestionVersionEntity.*` |
| `OptionSnapshot` | `id: UUID`, `text: String`, `isCorrect: boolean`, `orderNumber: int` | `QuestionOptionEntity.*` |
| `StatsSnapshot` | `questionsCount: long`, `totalPoints: long`, `averageDifficultyLevel: Double` | computed |

---

### 1.2 ExerciseSnapshotV2 (Full Task Structure)

**File**: `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV2.java`  
**Schema Version**: `2` (`ExerciseSnapshotV2.CURRENT_VERSION`)

```java
public record ExerciseSnapshotV2(
    int schemaVersion,                    // = 2
    Long exerciseId,                      // Exercise PK (Long)
    String code,                          // Exercise.code
    String title,                         // Exercise.title
    String description,                   // Exercise.description
    String exerciseType,                  // Exercise.exerciseType.name()
    String status,                        // Exercise.status.name()
    Integer basePoints,                   // Exercise.basePoints
    Integer estimatedTimeMinutes,         // Exercise.estimatedTimeMinutes
    String purpose,                       // Exercise.purpose
    String language,                      // Exercise.language
    String visibilityScope,               // Exercise.visibilityScope.name()
    SubjectSnapshot subject,              // denormalized
    List<TopicSnapshot> topics,           // denormalized
    List<Long> gradeIds,                  // exercise_grade links
    List<UUID> tagIds,                    // exercise_tag links
    List<QuestionSnapshotV2> questions,   // NESTED: Question → Tasks[] → Options[]
    StatsSnapshot stats                   // pre-computed
)
```

**Nested Records**:

| Record | Fields | Source |
|--------|--------|--------|
| `SubjectSnapshot` | `id: Long`, `name: String` | `SubjectEntity` |
| `TopicSnapshot` | `id: Long`, `name: String` | `Topic` (education dictionary) |
| `QuestionSnapshotV2` | `id: UUID`, `title: String`, `questionText: String`, `explanation: String`, `questionType: String`, `difficultyLevel: Integer`, `points: Integer`, `contentJson: String`, `tasks: List<TaskSnapshot>`, `options: List<OptionSnapshot>` (V1 compat from primary task) | `QuestionEntity.id`, `QuestionVersionEntity.*`, `TaskEntity.*` |
| `TaskSnapshot` | `id: UUID`, `position: int`, `taskType: String`, `content: String`, `contentJson: String`, `generalExplanation: String`, `stepByStepSolution: String`, `options: List<OptionSnapshot>` | `TaskEntity.*` |
| `OptionSnapshot` | `id: UUID`, `text: String`, `isCorrect: boolean`, `orderNumber: int` | `QuestionOptionEntity.*` |
| `StatsSnapshot` | `questionsCount: long`, `totalPoints: long`, `averageDifficultyLevel: Double` | computed |

---

## 2. Identifier Type & Source Matrix

| Level | Field | Java Type | JSON Key | Source Entity / Method | Generated at Snapshot Time? |
|-------|-------|-----------|----------|------------------------|----------------------------|
| **Exercise** | `exerciseId` | `Long` | `exerciseId` | `Exercise.getId()` (PK, auto-increment) | ❌ No — from live Exercise |
| **Subject** | `subject.id` | `Long` | `subject.id` | `SubjectEntity.getId()` | ❌ No — from dictionary |
| **Topic** | `topics[].id` | `Long` | `topics[].id` | `Topic.getId()` (education dictionary) | ❌ No — from dictionary |
| **Grade** | `gradeIds[]` | `Long` | `gradeIds[]` | `exercise_grade.grade_id` (FK) | ❌ No — from link table |
| **Tag** | `tagIds[]` | `UUID` | `tagIds[]` | `exercise_tag.tag_id` (FK) | ❌ No — from link table |
| **Question** | `questions[].id` | `UUID` | `questions[].id` | `QuestionEntity.getId()` (UUID.randomUUID() at creation) | ❌ No — from QuestionEntity |
| **Question (V1)** | `questions[].options[].id` | `UUID` | `questions[].options[].id` | `QuestionOptionEntity.getId()` (UUID.randomUUID() at creation) | ❌ No — from QuestionOptionEntity |
| **Question (V2)** | `questions[].tasks[].id` | `UUID` | `questions[].tasks[].id` | `TaskEntity.getId()` (UUID.randomUUID() at creation) | ❌ No — from TaskEntity |
| **Question (V2)** | `questions[].tasks[].options[].id` | `UUID` | `questions[].tasks[].options[].id` | `QuestionOptionEntity.getId()` (UUID.randomUUID() at creation) | ❌ No — from QuestionOptionEntity |
| **Question (V2 compat)** | `questions[].options[].id` | `UUID` | `questions[].options[].id` | Same as primary task's options (V1 compatibility) | ❌ No — from QuestionOptionEntity |

---

## 3. ID Origin Detail

### 3.1 Exercise ID (`Long`)
- **Source**: `Exercise` entity (table `exercise`, PK `id` BIGSERIAL)
- **Captured**: `ExerciseSnapshotFactory.buildSnapshotV1/V2` → `exercise.getId()`
- **Stored in**: `ExerciseReference.original_exercise_id` (provenance) AND inside snapshot JSON as `exerciseId`
- **Note**: The snapshot's `exerciseId` field duplicates the reference's `originalExerciseId` for self-contained rendering.

### 3.2 Question ID (`UUID`)
- **Source**: `QuestionEntity.id` (assigned in constructor: `this.id = UUID.randomUUID()`)
- **Captured**: `ExerciseSnapshotFactory.snapshotQuestionV1/V2` → `question.getId()`
- **Line refs**: 
  - V1: `ExerciseSnapshotFactory.java:216` → `question.getId()`
  - V2: `ExerciseSnapshotFactory.java:315` → `question.getId()`
- **Note**: Question ID is the **QuestionEntity aggregate root ID**, not the version ID. The version used is the PUBLISHED (or current) `QuestionVersionEntity`.

### 3.3 Task ID (`UUID`) — V2 only
- **Source**: `TaskEntity.id` (assigned in constructor: `this.id = UUID.randomUUID()`)
- **Captured**: `ExerciseSnapshotFactory.snapshotTask` → `task.getId()`
- **Line ref**: `ExerciseSnapshotFactory.java:334` → `task.getId()`
- **Note**: Each Task gets a fresh UUID when created. When copying tasks (e.g., creating draft from published), `TaskEntity(QuestionVersionEntity, TaskEntity source)` constructor generates a **new UUID** (`this.id = UUID.randomUUID()`).

### 3.4 Option ID (`UUID`)
- **Source**: `QuestionOptionEntity.id` (assigned in constructor: `this.id = UUID.randomUUID()`)
- **Captured**: 
  - V1: `ExerciseSnapshotFactory.snapshotOptionV1` → `option.getId()`
  - V2: `ExerciseSnapshotFactory.snapshotOptionV2` → `option.getId()`
- **Line refs**: 
  - V1: `ExerciseSnapshotFactory.java:230`
  - V2: `ExerciseSnapshotFactory.java:347`
- **Note**: When copying options (draft creation), `QuestionOptionEntity(TaskEntity, String, boolean, int)` constructor generates a **new UUID**.

---

## 4. Snapshot ID ↔ Entity ID Relationship

| Relationship | Preserved? | Mechanism |
|--------------|------------|-----------|
| `ExerciseReference.originalExerciseId` → `snapshot.exerciseId` | ✅ Yes | Both set from same `exercise.getId()` |
| `QuestionEntity.id` → `snapshot.questions[].id` | ✅ Yes | Direct copy at snapshot time |
| `TaskEntity.id` → `snapshot.questions[].tasks[].id` | ✅ Yes | Direct copy at snapshot time |
| `QuestionOptionEntity.id` → `snapshot.questions[].options[].id` / `tasks[].options[].id` | ✅ Yes | Direct copy at snapshot time |
| **Reverse lookup (snapshot ID → live entity)** | ⚠️ Possible but NOT used at runtime | IDs are preserved but runtime **never queries live tables** for snapshot-backed activities |

**Critical Architectural Invariant** (from `ActivityQueryServiceSnapshotImmutabilityTest`):
> Once an `ExerciseReference` is created, Activity runtime content is **independent** from the live Exercise Library. The snapshot JSONB is the **sole source of truth**. Live `Exercise`/`Question` tables are **never queried** for snapshot-backed Activities.

---

## 5. JSON Identifier Representation

### 5.1 V1 JSON Example (from `ActivityQueryServiceSnapshotImmutabilityTest.java:99-135`)

```json
{
  "schemaVersion": 1,
  "exerciseId": 500,
  "code": "EX-001",
  "title": "Original Exercise",
  "description": "Description",
  "exerciseType": "QUIZ",
  "status": "PUBLISHED",
  "basePoints": 10,
  "estimatedTimeMinutes": 30,
  "purpose": "practice",
  "language": "ru",
  "visibilityScope": "PUBLIC",
  "subject": { "id": 1, "name": "Mathematics" },
  "topics": [{ "id": 1, "name": "Algebra" }],
  "gradeIds": [1],
  "tagIds": [],
  "questions": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "title": "Question 1",
      "questionText": "What is 2+2?",
      "explanation": "Basic arithmetic",
      "questionType": "SINGLE_CHOICE",
      "difficultyLevel": 3,
      "points": 10,
      "options": [
        { "id": "b2c3d4e5-f6a7-8901-bcde-f23456789012", "text": "4", "isCorrect": true, "orderNumber": 1 },
        { "id": "c3d4e5f6-a7b8-9012-cdef-345678901234", "text": "5", "isCorrect": false, "orderNumber": 2 }
      ],
      "contentJson": null
    }
  ],
  "stats": { "questionsCount": 1, "totalPoints": 10, "averageDifficultyLevel": 3.0 }
}
```

### 5.2 V2 JSON Structure (inferred from record definitions and factory)

```json
{
  "schemaVersion": 2,
  "exerciseId": 500,
  "code": "EX-001",
  "title": "Original Exercise",
  "description": "Description",
  "exerciseType": "QUIZ",
  "status": "PUBLISHED",
  "basePoints": 10,
  "estimatedTimeMinutes": 30,
  "purpose": "practice",
  "language": "ru",
  "visibilityScope": "PUBLIC",
  "subject": { "id": 1, "name": "Mathematics" },
  "topics": [{ "id": 1, "name": "Algebra" }],
  "gradeIds": [1],
  "tagIds": [],
  "questions": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "title": "Question 1",
      "questionText": "What is 2+2?",
      "explanation": "Basic arithmetic",
      "questionType": "SINGLE_CHOICE",
      "difficultyLevel": 3,
      "points": 10,
      "contentJson": null,
      "tasks": [
        {
          "id": "d4e5f6a7-b8c9-0123-defa-456789012345",
          "position": 1,
          "taskType": "SINGLE_CHOICE",
          "content": "What is 2+2?",
          "contentJson": null,
          "generalExplanation": "Basic arithmetic",
          "stepByStepSolution": null,
          "options": [
            { "id": "b2c3d4e5-f6a7-8901-bcde-f23456789012", "text": "4", "isCorrect": true, "orderNumber": 1 },
            { "id": "c3d4e5f6-a7b8-9012-cdef-345678901234", "text": "5", "isCorrect": false, "orderNumber": 2 }
          ]
        }
      ],
      "options": [
        { "id": "b2c3d4e5-f6a7-8901-bcde-f23456789012", "text": "4", "isCorrect": true, "orderNumber": 1 },
        { "id": "c3d4e5f6-a7b8-9012-cdef-345678901234", "text": "5", "isCorrect": false, "orderNumber": 2 }
      ]
    }
  ],
  "stats": { "questionsCount": 1, "totalPoints": 10, "averageDifficultyLevel": 3.0 }
}
```

**Key V2 Differences**:
- `questions[].tasks[]` array with full per-task structure
- Each task has its own `id` (UUID), `position` (int), `taskType`, `content`, `contentJson`, `generalExplanation`, `stepByStepSolution`, `options[]`
- `questions[].options[]` retained for V1 backward compatibility (populated from primary task, position=1)

---

## 6. Fields Required for Student Answer Submission & Checking

Based on `StudentExerciseSnapshotService.java` and DTOs:

### 6.1 Fields Exposed to Student (Safe Rendering)

| Snapshot Field | Student DTO Field | Exposed? | Notes |
|----------------|-------------------|----------|-------|
| `question.id` (UUID) | `StudentSnapshotQuestionResponse.questionId` | ✅ Yes | Routes to `GET /api/v1/questions/{questionId}/student` |
| `question.title` | `title` | ✅ Yes | |
| `question.questionText` | `questionText` | ✅ Yes | |
| `question.questionType` | `questionType` | ✅ Yes | |
| `question.difficultyLevel` | `difficultyLevel` | ✅ Yes | |
| `question.points` | `points` | ✅ Yes | |
| `question.contentJson` | → `contentElements`, `inputs` | ✅ Sanitized | Correct answers stripped (`InputQuestionContent.correctAnswers` removed) |
| `question.options[].id` | `StudentSnapshotOptionResponse.id` | ✅ Choice types only | `isCorrect` **NEVER exposed** |
| `question.options[].text` | `text` | ✅ Choice types only | |
| `question.options[].orderNumber` | `orderNumber` | ✅ Choice types only | |
| **V2: `task.id`** | `StudentSnapshotTaskResponse.taskId` | ✅ Yes | |
| **V2: `task.position`** | `position` | ✅ Yes | |
| **V2: `task.taskType`** | `taskType` | ✅ Yes | |
| **V2: `task.content`** | `content` | ✅ Yes | |
| **V2: `task.contentJson`** | → `contentElements`, `inputs` | ✅ Sanitized | Correct answers stripped |
| **V2: `task.options[]`** | `options` | ✅ Choice types only | `isCorrect` stripped |
| **V2: `task.generalExplanation`** | — | ❌ No | Feedback governed by answer policy |
| **V2: `task.stepByStepSolution`** | — | ❌ No | Feedback governed by answer policy |

### 6.2 Answer Flow (Critical)

> **From `StudentExerciseSnapshotService.java:49-52`**:
> > **Answer flow.** This service is read-only. Answers are submitted through the existing student question endpoints (`GET /api/v1/questions/{questionId}/student` and `POST /api/v1/questions/{questionVersionId}/answer`), which grade against the **live published question version**. No parallel answer system is introduced here.

**Implication**: 
- Snapshot provides **rendering data only** (question text, options, structured content)
- Answer submission uses **live Question/QuestionVersion IDs** (`questionId` from snapshot routes to live endpoint)
- Grading happens against live published version, **not** the snapshot
- Snapshot IDs are used for **routing/display only**, not for answer validation

---

## 7. Exact Source References

| Component | File | Key Lines |
|-----------|------|-----------|
| `ExerciseSnapshotV1` record | `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV1.java` | 20-107 |
| `ExerciseSnapshotV2` record | `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV2.java` | 25-151 |
| `ExerciseSnapshotFactory.buildSnapshotV1` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 53-92 |
| `ExerciseSnapshotFactory.buildSnapshotV2` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 117-156 |
| `ExerciseSnapshotFactory.serializeV1` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 97-103 |
| `ExerciseSnapshotFactory.serializeV2` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 161-167 |
| `snapshotQuestionV1` (Question ID capture) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 210-227 |
| `snapshotQuestionV2` (Question ID capture) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 298-327 |
| `snapshotTask` (Task ID capture) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 329-344 |
| `snapshotOptionV1/V2` (Option ID capture) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 229-236, 346-353 |
| `QuestionEntity.id` (UUID generation) | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java` | 95-100 |
| `TaskEntity.id` (UUID generation) | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/TaskEntity.java` | 103, 126 |
| `QuestionOptionEntity.id` (UUID generation) | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | 87 |
| `StudentExerciseSnapshotService.readSnapshot` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java` | 149-199 |
| `StudentExerciseSnapshotService.mapQuestionV1/V2` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java` | 226-267, 294-341 |
| `ActivityQueryService` (immutability) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityQueryService.java` | 125-210 |
| `ExerciseReference` (storage) | `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java` | 24-96 |
| `ActivityCommandService.createExerciseReference` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandService.java` | 191-217 |

---

## 8. Summary of Key Findings

1. **All identifiers are copied from live entities at snapshot creation time** — none are generated during snapshotting.

2. **Identifier types are consistent**:
   - Exercise/Subject/Topic/Grade: `Long` (database PKs)
   - Question/Task/Option/Tag: `UUID` (domain-generated)

3. **Snapshot IDs preserve traceability** to original entities but **runtime never uses them for live lookups** — the snapshot is the sole source of truth for rendering.

4. **V2 adds Task-level IDs** (`UUID`) while maintaining V1 compatibility via duplicated `options` array on Question (sourced from primary task position=1).

5. **Answer checking uses live endpoints** — snapshot `questionId` (UUID) routes to `GET /api/v1/questions/{questionId}/student`, grading occurs against live published version.

6. **Security**: `isCorrect` flag on options is **stored in snapshot** but **never exposed** to student (stripped in `StudentSnapshotOptionResponse`).

7. **Known issue**: `ActivityCommandService.java:206` calls `exerciseSnapshotFactory.serialize(snapshot)` but only `serializeV1()` and `serializeV2()` exist — this would fail compilation/runtime for V1. (Out of audit scope but noted.)

---

## 9. Validation Checklist

- [x] V1 structure documented from source
- [x] V2 structure documented from source
- [x] All identifier types confirmed (Long vs UUID)
- [x] All identifier sources traced to entity constructors/factory methods
- [x] Snapshot-to-entity ID relationship confirmed
- [x] JSON field names match `@JsonProperty` annotations
- [x] Real JSON example from test code provided (V1)
- [x] V2 JSON structure inferred from records and factory
- [x] Student-facing fields mapped from snapshot to DTOs
- [x] Answer flow documented (snapshot for render, live for grade)
- [x] Exact file paths and line numbers provided

---

*Report generated by code audit — no execution, no modifications.*