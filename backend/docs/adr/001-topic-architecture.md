# ADR-001: Topic Architecture

## Status

Accepted (ready for implementation)

## Context

Topic is a structural unit of educational content within the SchoolPoint
hierarchy. The previous implementation had several architectural gaps:

1. **Topic belonged to GradeSubject directly**, bypassing Curriculum (КТП) —
   this made it impossible to have multiple curricula for the same GradeSubject
   (e.g., 2025 and 2026 plans).
2. **Topic lifecycle was implicit** — `publishedVersion != null` served as both
   versioning and status, mixing two concerns.
3. **No visibility/access control** — Topic had no mechanism to restrict who
   can see it.
4. **No estimated hours** — Topic lacked a business-relevant duration field.

## Decision

### Hierarchy (immutable)

```
EducationSystem
       ↓
Program
       ↓
GradeSubject
       ↓
Curriculum (КТП)  ← Topic references this aggregate via ManyToOne
       ↓
Topic             ← aggregate root
       ↓
Lesson            ← separate aggregate (referenced by Topic, not owned)
       ↓
Activity
```

### Aggregate Boundaries

**Topic is an aggregate root.** It holds a `@ManyToOne` reference to
`Curriculum`, which is a **separate aggregate**. Topic does *not* own
Curriculum; it only references it by foreign key.

**Lesson is NOT part of the Topic aggregate.** Lesson is itself a separate
aggregate root that references Topic via `@ManyToOne`. There is no
cascade, orphan removal, or lifecycle coupling between Topic and Lesson.
A Lesson can exist independently of Topic (within soft-delete rules),
and operations on Lesson never cascade to Topic.

**Topic does NOT own:**
- Assignments, progress, grades, deadlines
- Complex ACL (handled via VisibilityScope and TopicAccess for RESTRICTED)

### Aggregate Composition (Grouped Fields)

#### Identity
| Field | Type | Description |
|-------|------|-------------|
| `id` | Long (PK) | Auto-generated, immutable |

#### Parent Reference
| Field | Type | Description |
|-------|------|-------------|
| `curriculum` | `@ManyToOne → Curriculum` | Separate aggregate root. Set at creation, never changed. |

#### Business Fields
| Field | Type | Constraints |
|-------|------|-------------|
| `code` | String(50) | **NOT NULL, immutable after creation.** Unique within Curriculum (enforced by partial unique index). |
| `title` | String(255) | NOT NULL |
| `description` | TEXT | Nullable |
| `sortOrder` | Integer | NOT NULL. Unique within Curriculum. Gaps allowed. Manual ordering (no auto-renumbering). |
| `estimatedHours` | Integer | Nullable |

#### Lifecycle
| Field | Type | Description |
|-------|------|-------------|
| `status` | `TopicStatus` | `DRAFT`, `PUBLISHED`, `ARCHIVED`. See lifecycle table below. |

#### Versioning
| Field | Type | Initial | Description |
|-------|------|---------|-------------|
| `currentVersion` | Integer | `1` | Monotonically increasing counter. Incremented on **every edit of a PUBLISHED topic** (a new working version is created). |
| `publishedVersion` | Integer | `null` | Set to `currentVersion` on `publish()`. Indicates which version is live. |
| `snapshotId` | UUID | `null` | CMF snapshot reference. Set on `publish()`. Preserved on archive/restore. |

#### Visibility
| Field | Type | Description |
|-------|------|-------------|
| `visibilityScope` | `VisibilityScope` (enum) | `PRIVATE`, `CLASS`, `SCHOOL`, `PUBLIC`, `RESTRICTED`. Simple column, NOT `@Embedded`. |

#### Technical Fields (inherited from `ContentBaseEntity`)
| Field | Type | Description |
|-------|------|-------------|
| `createdAt` | Instant | Auto-set on creation |
| `updatedAt` | Instant | Updated on every mutation |
| `createdBy` | Long | FK → users |
| `updatedBy` | Long | FK → users |
| `version` | Long (optimistic lock) | **JPA-internal only.** NOT related to `currentVersion`. Does not participate in business logic. See Optimistic Locking section. |
| `isDeleted` | Boolean | Soft-delete flag |
| `deletedAt` | Instant | Soft-delete timestamp |

### Business Invariants

1. Topic always belongs to a Curriculum (cannot exist without КТП).
2. Curriculum always belongs to a GradeSubject.
3. Cannot create Topic in ARCHIVED Curriculum.
4. Cannot change Curriculum of an existing Topic (transfer is a separate
   scenario requiring data migration).
5. Cannot edit ARCHIVED Topic.
6. `code` is unique within Curriculum (unique partial index:
   `(curriculum_id, code) WHERE is_deleted = false`).
7. `sortOrder` is unique within Curriculum (unique partial index:
   `(curriculum_id, sort_order) WHERE is_deleted = false`).
8. Cannot publish Topic unless its parent Curriculum is PUBLISHED.
9. `code` is immutable after creation.

### Lifecycle (Status)

```
DRAFT ──→ PUBLISHED ──→ ARCHIVED
  ↑                          │
  └──────── RESTORE ─────────┘
```

#### State transition table

| # | Scenario | From | To | currentVersion | publishedVersion | snapshotId | Editing allowed? |
|---|----------|------|----|----------------|------------------|------------|------------------|
| 1 | **Create** | — | `DRAFT` | `1` | `null` | `null` | Yes |
| 2 | **First Publish** | `DRAFT` | `PUBLISHED` | unchanged | = currentVersion | = provided UUID | Yes |
| 3 | **Edit Draft** | `DRAFT` | `DRAFT` | unchanged | unchanged | unchanged | Yes |
| 4 | **Edit Published** | `PUBLISHED` | `PUBLISHED` | ++ | unchanged | unchanged | Yes |
| 5 | **Re-publish** | `PUBLISHED` | `PUBLISHED` | unchanged | = currentVersion | = new UUID | Yes |
| 6 | **Archive** | `PUBLISHED` | `ARCHIVED` | unchanged | unchanged | unchanged | No |
| 7 | **Restore** | `ARCHIVED` | `DRAFT` | unchanged | unchanged | unchanged | Yes (after restore) |

#### Detailed scenario descriptions

**1. Create**
```
status        = DRAFT
currentVersion = 1
publishedVersion = null
snapshotId    = null
```

Versioning fields are set to initial values. No content is live.

**2. First Publish (from DRAFT)**
```
status        = PUBLISHED
currentVersion = 1            // unchanged
publishedVersion = 1          // = currentVersion
snapshotId    = UUID           // CMF snapshot captures the content
```
Version 1 is now live. `currentVersion` does NOT increment — version 1
is both the working copy and the published copy.
Audit event: `TOPIC_PUBLISHED`.

**3. Edit Draft (while status is DRAFT)**
```
status        = DRAFT          // unchanged
currentVersion = 1             // unchanged (still working towards v1)
publishedVersion = null        // unchanged
```
Business fields (title, description, etc.) may be updated.
`currentVersion` stays at 1 — there is no published version yet, so
there is nothing to branch from. Editing a DRAFT is preparation for
the first publish, not a new version cycle.
Audit event: `TOPIC_UPDATED`.

**4. Edit Published (while status is PUBLISHED)**
```
status        = PUBLISHED      // unchanged
currentVersion = 2             // ++ — a new working version is created
publishedVersion = 1           // unchanged — users still see v1
snapshotId    = UUID            // unchanged
```
A new version cycle begins. `currentVersion` increments to indicate
that the editor is now working on version 2. Users continue to see
the content of `publishedVersion` (version 1). This matches the
classic CMS model: editing a published document creates a new draft
version.
Audit event: `TOPIC_UPDATED`.

**Version increment rule for `update()`:** Each call to `update()`
represents one completed edit session (a deliberate save by the
user, not an auto-save keystroke). `currentVersion` is incremented
**once per `update()` call** when the topic is PUBLISHED. If the
same topic is saved three times in separate sessions, the version
sequence would be: 1 (initial), 2 (first save), 3 (second save),
4 (third save). Auto-save or transient UI states must not call
`update()` — they operate on a client-side buffer until the user
explicitly saves.

**5. Re-publish (after editing a published topic)**
```
status        = PUBLISHED      // unchanged
currentVersion = 2             // unchanged
publishedVersion = 2           // = currentVersion
snapshotId    = new UUID        // new CMF snapshot
```
The working version 2 becomes live. `currentVersion` does NOT
increment — `publish()` only advances the pointer to the current
version, it does not create a new version number.
Re-publish is only allowed when `currentVersion > publishedVersion`
(i.e., the editor has made changes since the last publication).
Calling `publish()` when `currentVersion == publishedVersion`
is rejected — there are no new changes to publish.
Audit event: `TOPIC_PUBLISHED`.

**6. Archive**
```
status        = ARCHIVED
currentVersion = 2             // unchanged
publishedVersion = 1           // unchanged
snapshotId    = UUID            // unchanged
```
`publishedVersion` and `snapshotId` are preserved so that the
previously published content remains identifiable even after
archiving.
Audit event: `TOPIC_ARCHIVED`.

**7. Restore**
```
status        = DRAFT
currentVersion = 2             // unchanged
publishedVersion = 1           // unchanged
snapshotId    = UUID            // unchanged
```
Restore only changes the status. All version fields are preserved.
The topic can be edited again (new version cycle), and subsequently
re-published. After restore, `publishedVersion` still refers to the
last published content.
Audit event: `TOPIC_RESTORED`.

### Formal Behaviour of `publish()`

```pseudo
publish(snapshotId: UUID, publishedBy: Long):
    assert status is DRAFT or PUBLISHED
    assert curriculum.status is PUBLISHED
    assert not (status is PUBLISHED
                and publishedVersion is not null
                and currentVersion == publishedVersion)
              // no changes since last publish — reject

    this.publishedVersion = this.currentVersion
    this.snapshotId = snapshotId
    this.status = TopicStatus.PUBLISHED
    this.updatedBy = publishedBy

    // audit.record(TOPIC_PUBLISHED)
```

- `snapshotId` is provided by the caller (CMF creates the snapshot
  before calling publish). It is required (must not be null).
- **`currentVersion` is NOT incremented** by `publish()`. Incrementing
  happens when the editor starts modifying a published topic (see
  scenario 4). This distinguishes the classic CMS model: version
  represents a distinct content revision; publish makes a revision
  live.
- If the Topic is already PUBLISHED, `publishedVersion` advances to
  the (pre-existing) `currentVersion` **only if** `currentVersion > publishedVersion`
  (i.e., the editor has made changes since the last publish). If
  `currentVersion == publishedVersion` the operation is rejected —
  there are no new changes to publish.

### Formal Behaviour of `restore()`

```pseudo
restore(userId: Long):
    assert status is ARCHIVED

    this.status = TopicStatus.DRAFT
    // currentVersion:   unchanged (preserves version history)
    // publishedVersion: unchanged (keeps reference to last live version)
    // snapshotId:       unchanged (keeps reference to last snapshot)
    this.updatedBy = userId

    // audit.record(TOPIC_RESTORED)
```

Restore is a **status-only operation**. No version fields are modified.
After restore the topic is in DRAFT, can be edited, and can be
published again. When re-published after restore, `publishedVersion`
will be updated to the current `currentVersion` (nothing forces a
new version cycle — the editor may choose to edit first, which would
increment `currentVersion`).

### Version Storage

- **Topic does NOT store version history.** The `topic` table contains
  exactly one row per aggregate — the current state. Past content
  revisions are not materialised in the database.
- `currentVersion` and `publishedVersion` are **counters only**. They
  are not foreign keys; there is no `topic_version` table to join.
- **No `TopicVersion` entity exists.** If full versioning (history,
  diff, rollback) is required in the future, a new `TopicVersion`
  aggregate can be introduced without schema changes to the `topic`
  table — the existing `currentVersion` and `publishedVersion`
  counters provide the foundation.

### Snapshot Ownership

Content snapshots are owned and stored by the CMF (Content Management
Framework) module, not by Topic. The interaction follows a strict
caller-driven sequence:

```
1. TopicService.publish(caller)
2.   caller (usually CMF) creates an immutable snapshot of topic content
3.   CMF returns snapshotId (UUID)
4.   caller invokes topic.publish(snapshotId, userId)
5.     Topic sets: publishedVersion = currentVersion
                    snapshotId = provided UUID
                    status = PUBLISHED
6.     Topic returns
```

- Topic **never creates or manages snapshots**. It only stores the
  `snapshotId` provided by the caller.
- Topic **does not read or interpret snapshot data**. The content
  inside a snapshot is opaque to Topic.
- The CMF module is solely responsible for snapshot creation,
  storage, retrieval, and lifecycle.
- `snapshotId` is a **reference only**. The actual content lives in
  CMF. If the CMF snapshot is deleted, Topic retains the UUID but
  the content becomes inaccessible.

### `code` Lifecycle

- `code` is set at creation and is **immutable** thereafter.
- The `update()` method does NOT accept a `code` parameter.
- Uniqueness is enforced by a partial unique index
  `uq_topic_curriculum_code_active` on
  `(curriculum_id, code) WHERE is_deleted = false`.

### `sortOrder` Policy

- `sortOrder` is a user-defined integer.
- **Gaps are allowed** — no auto-renumbering.
- **No automatic reordering** — the client (API consumer or frontend)
  is responsible for assigning and adjusting `sortOrder` values.
- Uniqueness is enforced by a partial unique index
  `uq_topic_curriculum_sort_active` on
  `(curriculum_id, sort_order) WHERE is_deleted = false`.
- When reordering, the client sends the full sorted list of topic IDs
  with their new `sortOrder` values.

### Visibility Model

Uses the shared `VisibilityScope` enum:

| Value | Meaning |
|-------|---------|
| `PRIVATE` | Only the author/owner |
| `CLASS` | All members of a specific class |
| `SCHOOL` | All users of the school |
| `PUBLIC` | All platform users |
| `RESTRICTED` | Only explicitly permitted users/groups (via `TopicAccess`) |

`RESTRICTED` requires a separate `TopicAccess` entity (not implemented
in this phase).

### Versioning Strategy

`currentVersion` and `publishedVersion` follow the **classic CMS model**:

- **A new version is created when the editor modifies a PUBLISHED topic.**
  At that moment `currentVersion` increments, signalling that a new
  revision is in progress. The old `publishedVersion` remains unchanged,
  so users continue to see the last published content.
- **`publish()` does NOT create a new version.** It only advances the
  `publishedVersion` pointer to match `currentVersion`, making the
  working revision live. This is analogous to a CMS where "Save Draft"
  creates version N+1 and "Publish" sets `live = N+1`.
- **Editing a DRAFT topic does NOT increment `currentVersion`.**
  There is no published version to branch from. The first publish
  simply sets `publishedVersion = currentVersion (1)`.

The combination `status = PUBLISHED, publishedVersion = 2,
currentVersion = 4` is valid and meaningful:
- Users see version 2 (the last published snapshot).
- The editor is working on what will become version 4.
- Version 3 was started (an edit cycle was opened) but never
  published — it is an abandoned revision.

### Optimistic Locking

The `@Version Long version` field (inherited from `ContentBaseEntity`)
serves a **single purpose**: JPA optimistic concurrency control.

- It is **NOT part of the business model**.
- It is **NOT related** to `currentVersion` or `publishedVersion`.
- It is **NOT exposed** in API responses.
- It is incremented automatically by JPA/Hibernate on every write
  operation to prevent lost updates.
- Business logic must never read, write, or compare this field.

### Soft Delete

Inherited from `ContentBaseEntity`:
- `isDeleted` (boolean), `deletedAt` (timestamp).
- Archive (`status = ARCHIVED`) is a business-level lifecyle
  transition.
- Delete (`isDeleted = true`) is a technical record-hiding mechanism.
- Deleted records are excluded from all queries by default.
- Soft-deleted records do not block re-creation with the same
  `(curriculum_id, code)` because the unique index filters
  `WHERE is_deleted = false`.

## Consequences

- Topic creation requires an existing Curriculum (contextual, not
  standalone).
- All existing topics with `grade_subject_id` must be migrated to
  `curriculum_id` via a two-phase migration.
- The REST API is nested under
  `POST /api/v1/curricula/{curriculumId}/topics`.
- Future Lesson, Assignment, Versioning, Publication modules can be
  added without changing the Topic aggregate.
- RESTRICTED visibility is prepared for but not required at launch.

## Future Extension Points

- **Lesson**: Topic becomes parent of Lesson (already in hierarchy).
- **Assignment**: Assignment references Topic or TopicVersion.
- **Full Versioning**: `currentVersion`, `publishedVersion`,
  `snapshotId` enable history/comparison/rollback without schema
  migration.
- **Publication**: `status` provides basic lifecycle; a full
  publication workflow (approval, scheduling, review) can be layered
  on top.
- **TopicAccess**: Enables fine-grained access for RESTRICTED
  visibility.

## Rejected Alternatives

### 1. Topic → GradeSubject (direct parent)

**Rejected because:** Topic belonged to GradeSubject directly in the
previous implementation. This made it impossible to support multiple
curricula (КТП) for the same GradeSubject — all topics were shared
across curricula, losing the ability to have different topic sets for
different school years or teaching approaches.

**Chosen instead:** Topic references Curriculum, which itself belongs
to GradeSubject. This preserves the full hierarchy:
`GradeSubject → Curriculum → Topic`.

### 2. Using `CurriculumStatus` instead of `TopicStatus`

**Rejected because:** Although `CurriculumStatus` (DRAFT, PUBLISHED,
ARCHIVED) has the same literal values, it describes the lifecycle of
a different aggregate (Curriculum). The two aggregates can evolve
independently — e.g., Topic may later need `UNDER_REVIEW` or `LOCKED`
states that Curriculum does not need.

**Chosen instead:** A dedicated `TopicStatus` enum with the same
initial values but independent semantic scope.

### 3. `Visibility` as `@Embedded` value object

**Rejected because:** The `@Embedded Visibility` pattern (used by
CMF's `Draft`) wraps a single enum value in a separate class.
This adds complexity without benefit — the `visibilityScope` column
is directly on the `topic` table and needs no additional logic.

**Chosen instead:** A simple `@Enumerated` column
`visibility_scope VARCHAR(30) NOT NULL`.

### 4. Automatic distribution of existing Topics to Curricula during migration

**Rejected because:** A GradeSubject may have multiple Curricula
(e.g., КТП 2025, КТП 2026). Assigning topics to the "first" or
"any" curriculum would be a heuristic, not a business rule, and
could silently corrupt data.

**Chosen instead:** A two-phase migration:
- Phase 1 (V100): Add `curriculum_id` as nullable; keep
  `grade_subject_id` for backward compatibility.
- Phase 2 (admin tool): Manual assignment of each topic to the
  correct curriculum.
- Phase 3 (V10x): Make `curriculum_id NOT NULL` and drop
  `grade_subject_id` after all data is verified.

### 5. Removing the `code` field

**Rejected because:** Every entity in the education hierarchy
(Program, GradeSubject, Curriculum, Lesson, Activity) has a `code`
field as a business identifier. Removing it from Topic alone would
create an inconsistency. The `code` is also used in integrations,
data imports, and seed scripts.

**Chosen instead:** Keep `code` as an immutable business identifier,
unique within Curriculum, enforced by a partial unique index.

### Effective target resolution rule for `targetLessonsCount` (BE-6.4)

The effective number of lessons for a topic is resolved by the following
formula:

```text
effectiveTarget(topic, user) =
    topic.targetLessonsCount ?? user.defaultLessonsPerTopic ?? 5
```

#### Resolution order

1. **Topic override** — `topic.targetLessonsCount` is checked first. If it is
   not `null`, it is used as the effective target for the topic.
2. **User default** — if `topic.targetLessonsCount` is `null` (absent), the
   value of `user.defaultLessonsPerTopic` is used, provided it is not `null`.
3. **Constant fallback** — if both values are `null` (absent), the constant
   `5` is used (`TopicTargetResolver.DEFAULT_TARGET_LESSONS`).

`targetLessonsCount` is a nullable integer with allowed values `1..50`. A
`null` value means "no override"; an explicit number sets the topic override.
A non-null `topic.targetLessonsCount` always wins, regardless of the user's
default value.

#### Where the rule applies

- **Backend — source of truth.**
  - `TopicTargetResolver.effectiveTarget(Topic, UserEntity)`
    (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/service/TopicTargetResolver.java`)
    implements the formula and both null checks.
  - `ProgramService.applyLessonAggregates(...)`
    (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramService.java`)
    calls `effectiveTarget` for every topic and sums the results into
    `ProgramResponse.lessonsPlannedTotal` (`Σ effectiveTarget(topic, user)`).
  - The aggregate is returned by every endpoint that returns a
    `ProgramResponse`: `GET /api/v1/programs`,
    `GET /api/v1/programs/by-education-system/{educationSystemId}`,
    `GET /api/v1/programs/{id}`, and the program mutation endpoints
    (`POST /api/v1/programs`, `PUT /api/v1/programs/{id}`,
    `POST /api/v1/programs/{id}/publish`, `/archive`, `/restore`, `/draft`).
  - The user default is read and updated by `UserSettingsService`
    (`getDefaultLessonsPerTopic` / `updateDefaultLessonsPerTopic`) through
    `GET /api/v1/users/me/preferences` and
    `PATCH /api/v1/users/me/preferences`. Admin equivalents:
    `GET /api/v1/admin/users/{userId}/preferences` and
    `PATCH /api/v1/admin/users/{userId}/preferences`.
- **Frontend.** The frontend does not compute the effective target
  independently: there is no module or component in `frontend/src` that
  implements this formula or its fallback. The frontend consumes API responses
  (for example, program and topic payloads) without applying its own fallback.
  **The backend is the single source of truth** for the resolved value.

#### Semantics of `null` and absent fields

- `targetLessonsCount: null` means "reset the override": the topic uses
  `user.defaultLessonsPerTopic`, or the fallback `5` if the user default is
  also absent.
- An explicit integer `1..50` sets the topic override.
- For the presence-based
  `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` (BE-3.4):
  an absent `targetLessonsCount` field leaves the existing override
  unchanged; a present `null` resets it.
- For the full-replacement
  `PUT /api/v1/program-grade-subjects/{subjectId}/topics/{id}`: an omitted
  `targetLessonsCount` is treated as `null` and resets the override, just like
  an explicit `null`.

#### Legacy users and fallback to 5

- `users.default_lessons_per_topic` is added by migration `V228` as
  `INT NOT NULL DEFAULT 5`; existing rows receive `5`, and `UserEntity`
  initializes the field to `5`.
- For legacy accounts whose `defaultLessonsPerTopic` is not set, the effective
  value is `5`. `V228` makes the column `NOT NULL DEFAULT 5`, so a stored
  `null` is not possible in the current schema; however, the application layer
  keeps defensive handling for a hypothetical legacy schema without the
  `NOT NULL` constraint: `UserSettingsService.getDefaultLessonsPerTopic`
  returns `5` for a stored `null`, and `TopicTargetResolver.effectiveTarget`
  falls back to the constant `5` when `user.defaultLessonsPerTopic` is `null`.
- This fallback behavior remains in effect until `defaultLessonsPerTopic` is
  explicitly set through `PATCH /api/v1/users/me/preferences` (or
  `PATCH /api/v1/admin/users/{userId}/preferences` by an administrator). The
  allowed range is `1..50`. After it is set, topics without an override use
  the stored user default.
- If `ProgramService.resolveUser` cannot load the user record, it logs a
  warning and uses a fallback user with `defaultLessonsPerTopic = 5`, so
  reading program aggregates does not fail.

#### Override is not affected by changing the user default

- Changing `user.defaultLessonsPerTopic` does **not** affect topics whose
  `topic.targetLessonsCount` is set (not `null`). The topic override has
  priority and remains unchanged.
- Example:
  - the user default is `10` and the topic has `targetLessonsCount = 7`; the
    effective target is `7`;
  - the user changes `defaultLessonsPerTopic` from `10` to `3` via
    `PATCH /api/v1/users/me/preferences`; the topic with
    `targetLessonsCount = 7` continues to resolve to `7`;
  - only after the topic override is reset to `null` does that topic resolve
    to the user default `3` (or `5` if the user default is also absent).

#### Implementation status

As of 2026-12-21, all referenced pieces are implemented and merged into
`main`:

- The backend aggregates — `TopicTargetResolver` (`effectiveTarget`),
  `ProgramService.applyLessonAggregates` and
  `ProgramResponse.lessonsPlannedTotal` — are present in `main` (merged via
  PR #33, `1f1cdeca`; closes #25).
- The presence-based
  `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` (an absent
  field leaves the existing value unchanged, a present `null` resets it) is
  present in `main` (merged via PR #20, `7e454310`).
  `PUT /api/v1/program-grade-subjects/{subjectId}/topics/{id}` retains
  full-replacement semantics.
- The `targetLessonsCount` field is present in `TopicResponse` and
  `TopicUpdateRequest`, and is returned by all topic list/card responses,
  including the nested topic list
  (`GET /api/v1/programs/{programId}/subjects/{subjectId}/topics`; issue #23
  fixed via PR #33).
- The user default `defaultLessonsPerTopic` is exposed via
  `GET /api/v1/users/me/preferences` and updated via
  `PATCH /api/v1/users/me/preferences` (migration V228).

This status note was reconciled with `main` after PR #20 and PR #33 were
merged (coordination tracked in #24). It does not change the resolution order
or the semantics of the rule described above.
