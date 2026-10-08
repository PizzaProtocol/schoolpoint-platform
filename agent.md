# SchoolPoint — Agent Knowledge Base

> Purpose: persistent project context for OpenCode agents working on the SchoolPoint monorepo.
>
> This file is a **knowledge base and engineering contract**, not a substitute for reading the actual source code. When code and this document disagree, **the current source code, tests, migrations, and API contracts are authoritative**. Do not silently invent behavior from this document.

---

## 1. Project identity

**Project:** SchoolPoint

SchoolPoint is a digital educational ecosystem focused on learning, student progress, motivation, analytics, educational content, and interaction between students, teachers, parents, and school administrators.

### Product positioning

SchoolPoint is **not intended to replace a school electronic diary or school management system**.

It is intended to complement existing systems such as Dnevnik.ru / МЭШ and provide an educational layer:

- learning materials;
- teacher-created lessons;
- student work;
- progress tracking;
- analytics;
- gamification;
- achievements;
- ratings;
- XP / points;
- educational content authoring;
- homework;
- assessments;
- interactive educational tools.

The product should remain focused on education rather than becoming a generic school ERP.

---

# 2. Core product model

The major actors are:

- `STUDENT`
- `TEACHER`
- `PARENT`
- `ADMINISTRATOR`
- `SYSTEM_ADMIN`

### SYSTEM_ADMIN

Responsible primarily for system-level operations:

- system configuration;
- security;
- logs;
- audits;
- system integrity;
- approvals where appropriate;
- high-level reference/configuration management.

### ADMINISTRATOR

Responsible primarily for platform/business administration:

- platform data;
- moderation;
- schools;
- cities;
- reference data;
- operational administration.

Do not automatically merge these roles. Their responsibilities are intentionally different.

---

# 3. High-level educational architecture

The current target educational/content model is conceptually:

```text
Education System
    ↓
Program
    ↓
Program Grade / Classes Program
    ↓
Program Grade Subject / Class Subject
    ↓
Topic
    ↓
Section
    ↓
Lesson
    ↓
Activity
    ↓
Question
```

There is also a separate subject-oriented branch:

```text
Subject
    ↓
Teaching Range / Subject Grade Assignment
```

The subject branch describes **which grades a subject is taught in**, while the program branch describes **how a subject is actually assigned inside a particular educational program/class structure**.

### Important terminology

The architecture has evolved. Older names may still exist in code/database.

Current conceptual direction:

- `Program` — global/program-level educational definition.
- `Curriculum` — a version/year/context of a program.
- `CurriculumGrade` — grade within a curriculum.
- `CurriculumGradeSubject` / `ProgramGradeSubject` — subject assignment to a grade/program.
- `Subject` — reference dictionary entity.
- `Topic`
- `Section`
- `Lesson`
- `Activity`
- `Question`

Before introducing a new entity, inspect the current model and migrations. There has been substantial refactoring in this area.

---

# 4. Program / Curriculum architecture

A previously discussed final architecture was:

```text
Program (global)
    ↓
Curriculum (version/year)
    ↓
CurriculumGrade
    ↓
CurriculumGradeSubject
    ↓
Subject dictionary
    ↓
Topic
    ↓
Section
    ↓
Lesson
    ↓
Question
```

Another UI/product representation uses:

```text
Education System
    → Program
    → Grade
    → Subject
    → Topic
    → Lesson
    → Activity
```

These are not necessarily contradictory: the first is the persistence/domain architecture and the second is the user-facing content hierarchy.

### GradeSubject audit priority

The user explicitly identified the **GradeSubject module** as an area that must be audited carefully before adding more features.

Do not blindly add functionality on top of an unclear GradeSubject model.

Audit:

- entity relationships;
- ownership;
- uniqueness constraints;
- ordering;
- permissions;
- repository filtering;
- DTOs;
- validation;
- migrations;
- frontend API usage;
- legacy aliases;
- authorization;
- test coverage.

---

# 5. Subject grade range / teaching range

A separate reference concept was proposed:

```text
Subject → Teaching Range
```

Possible conceptual name:

- `SubjectGradeAssignment`
- `SubjectGradeRange`

Purpose:

> Define from which grade to which grade a subject is normally taught.

Do not confuse this with:

```text
ProgramGradeSubject
```

The latter is a concrete subject assignment inside a program/grade. The former is a general subject/reference rule.

---

# 6. Topic architecture

Topic was intentionally kept relatively simple.

Previously discussed decisions:

- Topic should not become an overloaded mega-entity.
- Topic should have a relationship to the relevant curriculum/context.
- Topic should support visibility.
- Topic should support lifecycle status.
- Topic versioning/publishing should be considered at the content level, not by stuffing every concern into Topic.

Previously discussed fields/concepts included:

```text
curriculum_id
visibilityScope
status
```

Visibility values discussed:

```text
PRIVATE
CLASS
SCHOOL
PUBLIC
RESTRICTED
```

Topic status:

```text
DRAFT
PUBLISHED
ARCHIVED
```

A previous migration proposal was `V100`.

Before modifying Topic, inspect the current entity and latest Flyway migration because the implementation may have moved beyond the original proposal.

---

# 7. Content Studio

Content Studio is a major part of SchoolPoint.

Purpose:

- teachers create educational content;
- organize content;
- create lessons;
- prepare material before teaching;
- publish material;
- control visibility;
- reuse educational structures.

The Content Studio context bar/navigation concept is approximately:

```text
Education System → Program → Grade → Subject
```

The UI has previously had issues with top-panel alignment and spacing. Preserve existing working logic while improving UI.

### Content visibility

Content may need to be:

- private;
- visible to a class;
- visible to a school;
- public;
- restricted to selected users.

The product direction also allows the possibility of paid content in the future.

Do not assume every piece of content is globally public.

---

# 8. Lesson architecture

Lessons are central content objects.

Conceptually:

```text
Topic
  ↓
Section
  ↓
Lesson
  ↓
Activities
```

Lesson content may include:

- text;
- mathematical expressions;
- media;
- activities;
- homework;
- interactive elements;
- teacher notes;
- drawings/annotations;
- other educational material.

### Critical lesson security rule

A lesson belongs to an ownership/security context.

A user must **not** be able to access or modify another user's private/draft lesson merely because they possess a generic permission such as `LESSON_VIEW` or `LESSON_EDIT`.

Object-level authorization is mandatory.

---

# 9. Critical security findings

These findings are extremely important and must not be forgotten.

## 9.1 Draft lessons data leak

A critical bug was found in the draft lesson dashboard flow.

Problem:

```text
EducationLessonRepository.findDraftLessons()
```

returned drafts without filtering by:

- creator/user;
- school;
- organization;
- or other appropriate ownership scope.

The controller/service chain also did not inject/use `CurrentUser` for this filtering.

Affected chain:

```text
LessonDashboardController
    ↓
LessonQueryService
    ↓
LessonService
    ↓
EducationLessonRepository.findDraftLessons()
```

Result:

> An authenticated user with `LESSON_VIEW` could see draft lessons belonging to other users globally.

This is a serious authorization/data-isolation defect.

### Required principle

Every query returning user-owned/private content must be checked for object/scope isolation.

Do not consider a permission check alone sufficient.

---

## 9.2 Lesson document access vulnerability

Previously identified:

```text
LessonDocumentController
```

had GET/PUT document operations where a user with broad lesson permissions could potentially read/write another lesson's document without object-level ownership/access checks.

Required:

- verify lesson access before reading;
- verify lesson access before writing;
- enforce ownership/scope;
- do not rely solely on `LESSON_VIEW` / `LESSON_EDIT`.

---

## 9.3 Media asset access vulnerability

Previously identified:

```text
MediaAssetController
GET /assets/{assetId}/download
```

did not adequately verify whether the requesting user had access to the lesson/content owning the asset.

Potential result:

> A user with a generic lesson permission could download an asset belonging to content in another program/context.

Required:

```text
asset → owning content/lesson → authorization context → current user
```

Authorization must be checked before returning the file.

---

## 9.4 General security rule

When working on any endpoint involving:

- lessons;
- topics;
- documents;
- media;
- homework;
- activities;
- quizzes;
- student work;
- teacher drafts;
- private content;

always ask:

> "What prevents User A from requesting User B's object ID directly?"

If the answer is only:

```text
@PreAuthorize(...)
```

or a generic permission, the implementation is probably incomplete.

---

# 10. Backend stack

Current backend direction:

- Java
- Spring Boot
- Spring Security
- Hibernate / JPA
- PostgreSQL
- Flyway
- JWT authentication

Previously noted versions:

```text
Spring Boot 3.4.4
Hibernate 6.6.11
PostgreSQL driver
```

Verify actual `pom.xml` / Gradle files before assuming versions have not changed.

Development database historically included:

- PostgreSQL
- Docker Compose

SQLite was used in older project stages; current architecture is PostgreSQL-oriented.

---

# 11. Backend architecture principles

The backend commonly follows layered/domain separation such as:

```text
Controller
    ↓
Query/Command Service
    ↓
Domain/Application Service
    ↓
Repository
    ↓
Database
```

Do not put business logic into controllers unless the existing architecture explicitly does so.

Use:

- DTOs for API contracts;
- services for business rules;
- repositories for persistence;
- validation annotations and explicit validation services;
- security checks at the appropriate application/domain boundary.

---

# 12. Authentication / identity

Authentication uses:

- JWT;
- Spring Security;
- identity/auth endpoints;
- JWT security filter.

Previously discussed areas include:

```text
/api/v1/identity
/api/v1/auth
```

Relevant concepts:

- `tokenVersion`
- password hash
- login identifier resolution;
- identity service;
- login diagnostics.

### Important frontend rule

React Query hooks that require authentication must not fire requests when there is no valid token.

A previous bug caused:

```text
/api/v1/profile/preferences
```

to be requested while no token existed, producing `401`.

Use appropriate `enabled` guards / auth-aware query conditions.

---

# 13. User entity

Previously discussed `User` concepts include:

```text
id
username
email
passwordHash
displayName
tokenVersion
role
```

Role enum:

```text
SYSTEM_ADMIN
ADMINISTRATOR
TEACHER
STUDENT
PARENT
```

Do not assume this exact field set is still unchanged; inspect the current entity.

---

# 14. Authorization

SchoolPoint uses permission-based authorization in addition to roles.

Permissions have been seeded for multiple modules.

Important concept:

```text
Role → Permission
```

but also:

```text
Permission → Object-level access
```

is necessary.

A permission answers:

> "May this type of user perform this type of action?"

Object-level authorization answers:

> "May this user perform this action on THIS object?"

Both are required.

### Developer/debugging requirement

The user previously wanted Spring Boot console output to make it obvious:

- which action was attempted;
- which permission/role is required;
- why authorization failed.

When improving security diagnostics, make the logs useful for developers/admins without exposing secrets.

Never log:

- passwords;
- JWTs;
- sensitive tokens;
- secrets.

---

# 15. PermissionCategory issue

A previously encountered runtime problem:

```text
No enum constant
ru.ildar.schoolpoint.authorization.security.model.PermissionCategory.CONTENT
```

This indicates a mismatch between persisted/configured permission category data and the Java enum.

When encountering similar errors:

1. inspect the enum;
2. inspect Flyway seed data;
3. inspect permission records;
4. verify spelling/casing;
5. verify migration ordering;
6. do not simply add an enum value without understanding why the DB contains it.

---

# 16. Permission database issue

Another encountered database error:

```text
null value in column "short_description"
of relation "permissions"
violates not-null constraint
```

This indicates seed/migration data was missing a required `short_description`.

When modifying permission migrations:

- inspect current schema;
- inspect all required columns;
- keep seed data valid;
- verify migration from a clean database where possible.

---

# 17. Flyway migrations

SchoolPoint has accumulated many Flyway migrations.

Previously referenced versions include:

```text
V99.5
V100
V101
V102
V103
V104
V105
V112
V126
V128
V129
V143
V144
V145
V146
```

These are historical references, not permission to assume exact current contents.

### Important migration rules

- Never rewrite an already-applied migration casually.
- Prefer a new migration for schema changes.
- Inspect migration history before adding a new version.
- Check constraints, indexes, foreign keys, nullability, and seed data.
- Test migrations from a clean database when possible.
- Ensure application entities and database schema stay aligned.

---

# 18. Homework module

Homework backend was implemented.

Previously created:

```text
V143__create_homework_tables.sql
V144__seed_homework_permissions.sql
V145__seed_homework_audit_events.sql
```

The backend includes concepts around:

- homework;
- homework items;
- ordering;
- archive/restore;
- lesson relationship.

Previously discussed controller endpoints included:

```text
GET /api/v1/lessons/{lessonId}/homework
```

and homework/item/reorder/archive/restore operations.

### Homework permissions

Previously introduced permissions include:

```text
HOMEWORK_VIEW
HOMEWORK_CREATE
HOMEWORK_EDIT
HOMEWORK_DELETE
HOMEWORK_ARCHIVE
HOMEWORK_RESTORE
QUIZ_VIEW
```

Always verify exact current permission names in source/database.

### Frontend placement

The intended lesson UI architecture:

```text
LessonDetailPage
    ↓
LESSON_TABS
    ↓
"Домашнее задание"
    ↓
LessonHomeworkWorkspace
```

Homework was intended as the **5th tab**.

Conceptually:

```tsx
<LessonHomeworkWorkspace
    lessonId={...}
    readOnly={...}
/>
```

The exact current tab order must be verified in source.

### UI reuse

Homework should reuse established patterns from:

```text
LessonActivitiesWorkspace
```

especially:

- item layout;
- dialogs;
- drag-and-drop;
- ordering;
- permission checks.

Avoid creating a completely unrelated UI pattern.

---

# 19. Quiz / Assessment module

Assessment architecture includes concepts such as:

```text
Question
QuestionVersion
QuestionOption
```

Enums/concepts:

```text
QuestionType
DifficultyLevel
ContentScope
```

Quiz architecture includes:

```text
QuizEntity
QuizVersionEntity
QuizType
QuizStatus
```

At one point the Quiz API was not yet available, which led to the proposal of a frontend:

```text
QuizPicker
```

Do not assume Quiz APIs exist merely because the frontend architecture expects them. Check the current backend.

---

# 20. Math editor

SchoolPoint has a mathematical editor integrated into content/lesson editing.

Previously implemented concepts include:

- Smart Math Detection;
- MathAutocomplete;
- MathBlock;
- `mathCommands.ts`;
- KaTeX preview;
- popover behavior;
- focus-trap fixes;
- text-to-math conversion.

### Critical distinction

There are separate contexts:

```text
Lesson Editor
Task Editor
```

A previously identified bug involved formulas when navigating back through lessons.

### Hard rule

If a task explicitly concerns the Lesson Editor:

> **Do not modify Task Editor logic unless the task explicitly says so.**

In particular:

> Do not move Task Editor's `onConvertWholeBlock` logic into Lesson Editor.

Do not change backend APIs as a side effect of a frontend formula-editor fix unless explicitly required.

---

# 21. Text → Math conversion

A recent fix in:

```text
TextNode.tsx
```

added missing:

```text
mergeBefore
mergeAfter
```

parameters around line ~206 in the historical implementation.

Additional unit tests were added in:

```text
editorStore.test.ts
```

for partial conversion scenarios.

When working on text/math conversion:

- preserve partial conversion behavior;
- preserve surrounding text nodes;
- test conversion at beginning/middle/end;
- test mixed text/math content;
- avoid whole-block conversion when only a selection should convert.

---

# 22. Lesson editor state / navigation

A UX issue was identified:

> When returning to a lesson, the content position can change, forcing the user to search for the previous content.

The intended behavior is to preserve/recover the relevant content position/context when navigating back.

When fixing this, avoid global scroll hacks if a more robust content/editor state solution exists.

Possible state dimensions to inspect:

- lesson ID;
- activity ID;
- block/node ID;
- selected element;
- scroll position;
- editor state;
- route state.

Do not implement a random timeout-based scroll restoration without understanding the editor lifecycle.

---

# 23. Drawing / image annotation

A product requirement was discussed:

> Users should be able to draw directly over uploaded images in React.

This is intended for educational content/lesson workflows.

Potential capabilities:

- freehand drawing;
- colors;
- eraser;
- line/shape tools;
- undo/redo;
- annotations over an image;
- persistent result;
- resizing/scaling;
- possibly touch/pointer support.

### Previously observed drawing bugs

1. Selected drawing color did not apply immediately.
2. The first stroke could use the previous color, while the selected color appeared only after mouse release.
3. Crossed/intersecting lines could not always be deleted.
4. Deleting intersecting lines could cause a console error.

### Engineering lesson

Color/tool state must be captured at the moment a stroke starts, not read from stale state after rendering.

For pointer drawing:

```text
pointerdown
    capture current tool/color
pointermove
    use captured stroke state
pointerup
    commit stroke
```

Avoid closures that read an outdated React state value during the stroke.

For object deletion:

- do not assume geometric intersection means a single object;
- safely handle multiple intersections;
- guard against undefined/deleted objects;
- ensure hit-testing and object identity are stable.

---

# 24. Frontend stack

Current frontend direction:

- React 18+
- TypeScript
- Vite
- Material UI (MUI)
- React Query
- Framer Motion

The UI has:

- dark/light themes;
- design tokens;
- accent colors;
- admin dashboards;
- Content Studio;
- lesson editor;
- interactive educational components.

---

# 25. Frontend architecture principles

Use existing feature boundaries.

Do not introduce a second state architecture for a feature that already has:

- API hooks;
- stores;
- query hooks;
- shared components;
- existing patterns.

Prefer:

```text
feature/
    api/
    components/
    hooks/
    pages/
    store/
    types/
```

according to the current repository structure.

Before changing a feature:

1. locate the existing implementation;
2. identify source of truth;
3. identify API contract;
4. identify state owner;
5. inspect tests;
6. make the smallest correct change.

---

# 26. React Query

React Query is used for server state.

Important rule:

Authenticated queries should be guarded.

Example conceptual pattern:

```ts
useQuery({
  queryKey: [...],
  queryFn: ...,
  enabled: Boolean(token),
})
```

Do not let profile/preferences/etc. fire before authentication is ready.

### Hooks rules

A recent debugging session involved "Rules of Hooks" errors.

Important principle:

> Hooks must always be called unconditionally and in the same order on every render.

Do not "fix" a Rules of Hooks problem by arbitrarily moving hooks into conditionals.

The previously audited files:

```text
useActivePrograms.ts
```

and another related hook were determined to already call hooks unconditionally.

When investigating a Rules of Hooks error:

- inspect actual control flow;
- inspect duplicate React versions;
- inspect conditional component rendering;
- inspect custom hooks;
- inspect bundler/module duplication;
- do not assume the first reported file is the root cause.

---

# 27. GradeSubject update validation

A previously encountered backend issue:

`GradeSubjectUpdateRequest` had:

```java
@Positive
```

on `sortOrder`.

Frontend could legitimately send:

```text
0
```

This caused HTTP 400.

The correct validation was changed to:

```java
@PositiveOrZero
```

because zero is a valid first ordering position.

General lesson:

> Validate according to domain semantics, not arbitrary numeric assumptions.

---

# 28. Navigation

SchoolPoint has dynamic/navigation architecture.

A previously discussed endpoint:

```text
GET /api/navigation
```

There was debate about returning UI state such as:

```text
visible
expanded
```

The preferred architectural principle was:

- backend should provide navigation structure/authorization;
- transient UI state such as expanded/collapsed should remain client-side.

Do not unnecessarily persist UI state in the backend.

### Legacy navigation aliases

There were two menu items representing similar "subjects by grade" concepts:

```text
REFERENCE_GRADE_SUBJECTS
SubjectGradeRule
```

The recommendation was to keep:

```text
REFERENCE_GRADE_SUBJECTS
```

as a legacy alias where backward compatibility is required.

Do not remove a legacy identifier merely because a newer name exists.

---

# 29. Admin UI

Admin functionality includes:

- dashboard;
- access management;
- roles matrix;
- permissions;
- moderation;
- reference data;
- system administration.

Role assignment UI has been implemented as a two-column panel:

```text
Assigned roles | Available roles
```

with drag/drop and buttons.

When modifying it, preserve working interaction semantics.

---

# 30. Moderation

Moderation requests were discussed for:

- cities;
- streets;
- schools;
- reference data.

Flow:

```text
NEW
  ↓
IN_PROGRESS
  ↓
RESOLVED
  ↓
WAITING_FOR_FEEDBACK
  ↓
CLOSED
```

After successful moderation resolution, an email can be sent asking the user for a rating from 1–5.

Do not confuse moderation workflow with ordinary CRUD.

---

# 31. Audit module

SchoolPoint has an audit system.

Previously implemented concepts:

- `AuditRecord`
- `AuditEventComposer`
- audit DSL
- audit event types
- hash-chain integrity
- SHA-256
- pessimistic locking
- CSV/JSON export
- checksum

### Hash chain

Audit integrity uses a chained hash approach.

Do not casually modify historical audit records or bypass the chain.

### Audit event types

The enum has included events such as:

```text
LOGIN_SUCCESS
USER_CREATED
ROLE_ASSIGNED
TOPIC_CREATED
```

and many others.

The project direction was to establish a **single source of truth** for audit event types, potentially:

```text
YAML
    ↓
Java
    ↓
TypeScript
```

Avoid maintaining duplicated event definitions manually where generation can guarantee consistency.

---

# 32. Logging / observability

Previously implemented/logging areas include:

```text
logback-spring.xml
RequestLoggingFilter
ConsoleLayout
```

Logging should help developers understand:

- request;
- authenticated user;
- operation;
- authorization result;
- validation failure;
- relevant IDs;
- exception root cause.

Never log secrets or credentials.

For authorization failures, useful diagnostics include:

```text
ACTION
RESOURCE
RESOURCE_ID
CURRENT_USER
REQUIRED_PERMISSION
DECISION
REASON
```

while respecting privacy/security.

---

# 33. Content service direction

A proposed service decomposition included:

```text
ContentService
LessonService
SimulationService
MediaService
CompanionContentService
ContentPublishingService
```

These names represent architectural direction, not necessarily current exact class names.

Before introducing another service, inspect existing boundaries.

Avoid service explosion where a simple domain service is enough.

---

# 34. Gamification

Gamification is a core product idea.

Concepts:

- points;
- XP;
- levels;
- titles;
- achievements;
- ratings;
- subject-specific ratings;
- global ratings.

Example early-user title:

```text
Green Cucumber
```

There are conceptually two scales:

1. general/global;
2. subject-specific.

Achievements can be driven by JSON-like trigger conditions.

Parents may be able to award points when students reach certain thresholds.

Do not tightly couple gamification to grade storage. It should be possible to evolve scoring rules independently.

---

# 35. Student progress

The product should make progress visible and motivating.

Potential data:

- grades;
- XP;
- achievements;
- level;
- subject performance;
- historical progress;
- rankings;
- activity completion.

The product goal is not merely to store grades; it is to turn performance data into actionable learning feedback.

---

# 36. Teacher workflows

Teacher should be able to:

- create lessons;
- prepare lesson material;
- publish material;
- maintain notes;
- assign homework;
- create/select assessment content;
- manage content visibility;
- work with students;
- potentially invite students;
- potentially share a lesson with a class.

The teacher workflow should be optimized for content creation rather than administrative complexity.

---

# 37. Lesson scheduling / guest students

A product idea was discussed:

When creating a lesson, a teacher can assign:

- date;
- time.

When the scheduled time arrives:

- a link can be sent to a configured student.

Important:

> The student does not necessarily need to have a registered SchoolPoint account.

The system should be able to support a guest/student-link flow where appropriate.

This has security implications:

- tokenized invitation links;
- expiration;
- access scope;
- replay protection;
- ability to revoke;
- no accidental access to unrelated content.

Do not implement guest access as a simple public lesson URL.

---

# 38. Parent role

Parent functionality is oriented toward:

- viewing student progress;
- motivation;
- awarding points at thresholds;
- understanding learning outcomes.

Do not give parents unrestricted teacher/admin access.

Object-level authorization is especially important for parent → child relationships.

---

# 39. Privacy / PII

SchoolPoint deals with educational information and potentially personally identifiable information.

Previously discussed principles:

- minimize stored PII;
- avoid unnecessary full names;
- consider email-based identity where appropriate;
- consider parental consent;
- consider anonymity preferences;
- carefully control access to student information.

Never expose student information through broad endpoints merely because a user has a generic role.

---

# 40. API conventions

Backend API commonly uses:

```text
/api/v1/...
```

Keep API versioning consistent.

When adding endpoints:

- define authorization;
- define DTOs;
- validate inputs;
- check object-level access;
- define error semantics;
- add tests;
- update frontend endpoint registry/hooks;
- consider audit events.

Do not create an endpoint without deciding who can access it and which object it operates on.

---

# 41. Frontend API endpoint registry

The frontend has a central endpoint definition pattern (historically `endpoints.ts`).

Homework-related endpoint names that were previously proposed:

```text
lessonHomework
homework
homeworkArchive
homeworkRestore
homeworkItems
homeworkItem
homeworkItemsReorder
```

Exact paths must be verified against the current backend.

Do not duplicate URL strings throughout components.

---

# 42. Testing philosophy

Testing is not optional for security-sensitive or stateful changes.

Important test categories:

### Backend

- controller tests;
- service tests;
- repository tests;
- authorization tests;
- validation tests;
- migration tests where practical;
- isolation tests.

### Frontend

- unit tests;
- store tests;
- component tests;
- interaction tests;
- conversion edge cases.

### Critical authorization test pattern

Never test authorization with only one user.

At minimum:

```text
User A owns object X
User B attempts to access object X
→ denied
```

Also test:

```text
User A → own object → allowed
User A → another user's object → denied
Admin → allowed where intended
```

This is particularly important for lessons, drafts, media, documents, homework, and student work.

---

# 43. Existing test lesson from dashboard draft leak

A previous test suite used a single `adminToken`.

That was insufficient because it could prove:

> "An admin can see drafts"

but not:

> "User A cannot see User B's drafts."

For object isolation, tests must include **multiple principals**.

---

# 44. UI/UX principles

The user strongly prefers:

- clear;
- modern;
- practical;
- educational;
- low-friction interfaces.

Do not redesign working functionality merely for aesthetics.

### Critical principle

> **Do not change working logic while redesigning UI.**

Separate:

```text
visual change
```

from:

```text
behavioral change
```

If a UI task says to improve appearance, preserve API calls, state transitions, validation, and existing business logic unless a behavior change is explicitly requested.

---

# 45. MUI / design system

Frontend uses Material UI.

There are:

- design tokens;
- dark/light themes;
- accent colors.

When adding components:

- reuse existing MUI patterns;
- reuse theme tokens;
- avoid hardcoded colors when a theme token exists;
- preserve dark/light compatibility;
- avoid introducing a second styling system without a strong reason.

---

# 46. Framer Motion

Framer Motion has been used for animations.

Use animation deliberately.

Avoid:

- unnecessary animation;
- layout shifts;
- animation that interferes with editors;
- animation that harms keyboard accessibility.

Content editors should prioritize stability over decorative motion.

---

# 47. Math editor debugging rules

When debugging editor problems:

1. reproduce in the exact editor;
2. determine whether issue is:
   - parsing;
   - conversion;
   - state;
   - rendering;
   - selection;
   - focus;
   - persistence;
   - navigation;
3. inspect store transitions;
4. inspect node identity;
5. add a focused regression test;
6. do not modify unrelated editor implementations.

### Explicit editor boundary

```text
Lesson Editor ≠ Task Editor
```

A fix in one should not automatically be copied to the other.

---

# 48. Drag-and-drop

Drag/drop has been used in several interfaces.

A previous drag snap-back bug was fixed.

When implementing/reworking DnD:

- distinguish drag preview from persisted order;
- update state only after valid drop;
- preserve server ordering;
- handle failed requests;
- avoid optimistic UI that cannot rollback correctly;
- keep stable IDs;
- test reorder and cancellation.

For persisted ordering, `sortOrder = 0` is valid.

---

# 49. State management rule

Before introducing local state, determine whether the value is:

- server state;
- URL state;
- global application state;
- feature state;
- ephemeral UI state.

Use the smallest appropriate scope.

Do not put every state value into a global store.

Do not persist temporary UI state in backend entities.

---

# 50. Database / JPA rules

When modifying JPA entities:

- inspect existing mappings;
- inspect owning side of relationships;
- inspect cascade settings;
- inspect orphan removal;
- inspect fetch strategy;
- inspect indexes/constraints;
- inspect migration compatibility.

Do not rely on Hibernate auto-DDL as the production schema source if Flyway is authoritative.

---

# 51. Repository security

Repositories should not expose unsafe "find by ID" access paths without a corresponding authorization layer.

For user-owned objects, prefer queries that can encode scope when appropriate, e.g. conceptually:

```text
findByIdAndOwner(...)
findByIdAndSchool(...)
findByIdAndAccessibleTo(...)
```

rather than:

```text
findById(...)
```

followed by forgetting to authorize.

However, do not blindly change every repository signature. Inspect architecture and transaction boundaries first.

---

# 52. Service-layer authorization

Object-level authorization may be enforced:

- in controller/application service;
- in dedicated authorization service;
- in repository query;
- or a combination.

The important requirement is not the exact location.

The requirement is:

> It must be impossible to accidentally return or mutate an object outside the current user's access scope.

Prefer centralized reusable authorization logic over duplicated ad-hoc checks.

---

# 53. Error handling

When fixing an error:

1. identify root cause;
2. reproduce;
3. inspect stack trace;
4. inspect request payload;
5. inspect backend logs;
6. inspect DB constraints;
7. add regression test;
8. make minimal fix;
9. rerun relevant tests.

Do not silence errors just to make the console clean.

---

# 54. Development workflow for OpenCode

> **Historical reference only.** The authoritative engineering workflow is defined in `AGENTS.md`.
> Do not treat this section as an alternative workflow.

Before changing code:

```text
1. Read relevant source files.
2. Read related tests.
3. Read relevant Flyway migrations.
4. Trace API flow end-to-end.
5. Identify ownership/security boundaries.
6. Identify existing patterns.
7. Make smallest safe change.
8. Add/adjust regression tests.
9. Run targeted tests.
10. Run TypeScript/ESLint/build checks where applicable.
11. Review diff.
12. Report exactly what changed.
```

Do not start by rewriting architecture.

---

# 55. "Read before edit" rule

OpenCode must not assume that remembered architecture equals current implementation.

For every task:

- search the repository first;
- find the exact file;
- inspect neighboring code;
- inspect imports;
- inspect usages;
- inspect tests;
- inspect endpoint contract.

Especially for:

- authentication;
- permissions;
- lessons;
- Content Studio;
- math editor;
- GradeSubject;
- homework;
- migrations.

---

# 56. Minimal-change principle

The project has many interacting modules.

A seemingly small change can break:

- lesson editor;
- task editor;
- math conversion;
- permissions;
- React Query;
- API contracts;
- migrations.

Therefore:

> Make the smallest change that correctly fixes the identified root cause.

Do not refactor unrelated code during a bug fix unless required to make the fix safe.

---

# 57. Do not hide root causes

Bad fixes include:

- disabling a failing test;
- weakening validation;
- catching and ignoring exceptions;
- hiding console errors;
- adding arbitrary timeouts;
- making endpoints public;
- removing authorization;
- duplicating state;
- changing an enum just to satisfy a database value;
- changing API contracts to work around a frontend bug.

If a workaround is necessary, document it and identify the underlying cause.

---

# 58. Security-first checklist

For every new endpoint or feature:

```text
[ ] Who can call it?
[ ] Which permission is required?
[ ] Which roles normally receive that permission?
[ ] Which object is being accessed?
[ ] Who owns the object?
[ ] Can another user guess the object ID?
[ ] What happens if another user's ID is supplied?
[ ] Is school/organization/program scope enforced?
[ ] Is private/draft visibility enforced?
[ ] Are media/files protected?
[ ] Are GET and PUT/DELETE equally protected?
[ ] Are tests written with multiple users?
[ ] Is the action audited where appropriate?
```

---

# 59. Content access model

Do not treat content as globally accessible.

A useful conceptual access chain is:

```text
Current User
    ↓
Role / Permission
    ↓
Organization / School / Class / Program relationship
    ↓
Content visibility
    ↓
Content owner
    ↓
Specific object
```

The exact chain varies by entity, but the concept is essential.

---

# 60. Guest access model

Guest access is a separate security model.

A guest lesson link should conceptually include:

```text
opaque token
    ↓
invitation/lesson binding
    ↓
expiration
    ↓
scope
    ↓
optional student identity
```

Never expose:

```text
/lessons/123
```

as an implicit public-access mechanism.

---

# 61. Content publishing

Publishing should be treated as a state transition, not merely a boolean.

Potential states:

```text
DRAFT
PUBLISHED
ARCHIVED
```

Publishing may require:

- validation;
- ownership;
- permission;
- audit;
- version handling.

Do not assume editing a published object should mutate the exact same immutable version if the architecture eventually requires versioning.

---

# 62. Content versioning

Versioning is a recurring architectural concern.

When implementing versioning:

- separate logical identity from version identity;
- define which version is published;
- define draft behavior;
- define rollback;
- define references from activities/questions;
- define audit behavior.

Do not add a `version` integer field and assume the problem is solved.

---

# 63. Media

Media assets are part of educational content.

Media handling should consider:

- ownership;
- lesson/content relationship;
- access permissions;
- download authorization;
- lifecycle;
- deletion;
- references;
- storage location.

A media asset URL/token should not become a bypass around lesson authorization.

---

# 64. Documents

Lesson documents can contain the core educational content.

Treat document access as sensitive.

Every read/write operation should enforce the same access model as the parent lesson.

Do not secure:

```text
GET /lessons/{id}
```

while leaving:

```text
GET /lessons/{id}/document
```

unprotected.

---

# 65. Audit requirements

Audit events should exist for meaningful security/business operations, especially:

- authentication;
- user creation;
- role assignment;
- permission changes;
- content creation;
- content publishing;
- content archive;
- homework operations;
- sensitive access where required.

Audit data should be append-oriented and integrity-protected.

---

# 66. SchoolPoint content services — conceptual direction

Potential service boundaries:

```text
ContentService
LessonService
SimulationService
MediaService
CompanionContentService
ContentPublishingService
```

Possible future extension:

```text
HomeworkService
AssessmentService
QuizService
QuestionService
```

But do not create services just because a name appears here.

Use actual domain complexity to justify boundaries.

---

# 67. Current/known technical debt

Known areas requiring caution:

1. Object-level authorization across content endpoints.
2. Lesson draft isolation.
3. Media asset access control.
4. Lesson document access control.
5. GradeSubject architecture audit.
6. Legacy navigation aliases.
7. Quiz API/frontend synchronization.
8. Math editor complexity.
9. Drawing/editor pointer-state bugs.
10. Migration/schema drift.
11. Permission enum/seed synchronization.
12. React Query authentication guards.
13. Test isolation between multiple users.

---

# 68. Known bug patterns

## Stale React state

Symptoms:

- first drawing stroke uses previous color;
- first interaction after selecting a tool behaves incorrectly.

Likely cause:

- event handler closure captured old state.

Fix pattern:

- capture immutable interaction state on `pointerdown`;
- use that state through the stroke.

---

## Scroll/navigation state loss

Symptoms:

- returning to lesson moves to wrong location.

Investigate:

- route transitions;
- editor state restoration;
- content IDs;
- scroll containers;
- virtualization;
- async rendering.

Do not use arbitrary delays as the primary fix.

---

## Crossed drawing deletion

Symptoms:

- intersecting lines cannot be deleted;
- console error.

Investigate:

- hit-test;
- multiple intersection results;
- object lifecycle;
- undefined IDs;
- stale canvas object references.

---

## React Query 401 before login

Cause:

- query executes before token is available.

Fix:

- auth-aware `enabled`.

---

## `sortOrder = 0` validation

Cause:

- `@Positive`.

Fix:

- `@PositiveOrZero`.

---

## Permission enum mismatch

Cause:

- DB seed/configuration and Java enum diverged.

Fix:

- synchronize source of truth and migration data.

---

# 69. Current repository context

The project has been worked on as:

```text
SchoolPoint-Monorepo
```

A previously used backend path was:

```text
/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/backend
```

This is a developer-machine path and may differ on another machine.

Do not hardcode it into application code.

The environment has been macOS/darwin.

---

# 70. OpenCode / Mem0 context

OpenCode has been used for SchoolPoint development.

A Mem0 MCP/plugin integration was configured/being debugged previously, but `MEM0_API_KEY` was not set at that time.

Do not assume Mem0 is available.

If an MCP/plugin fails:

- continue with local repository evidence where possible;
- do not invent retrieved memory;
- do not block ordinary development on an optional memory service.

---

# 71. Git/diff discipline

Before completing a task:

```text
git diff
git status
```

Review:

- unintended files;
- generated files;
- migrations;
- formatting changes;
- unrelated refactors.

Do not commit unrelated changes.

If a migration is added, verify it is actually required.

---

# 72. Definition of done

A feature/bugfix is not complete merely because the code compiles.

Minimum definition:

```text
[ ] Root cause identified.
[ ] Correct source files changed.
[ ] No unrelated behavior changed.
[ ] Authorization considered.
[ ] API contract preserved unless intentionally changed.
[ ] Database compatibility checked.
[ ] Regression test added for important bugs.
[ ] Existing relevant tests pass.
[ ] TypeScript checks pass for frontend changes.
[ ] ESLint passes for frontend changes.
[ ] Build passes where appropriate.
[ ] Diff reviewed.
```

For security-sensitive changes:

```text
[ ] Cross-user access test exists.
[ ] Direct-ID attack scenario tested.
[ ] GET tested.
[ ] Mutation endpoint tested.
[ ] Media/document child endpoint tested where relevant.
```

---

# 73. Rules for AI agents

## Never do this

- Do not guess the current implementation.
- Do not rewrite large modules without evidence.
- Do not change Task Editor while fixing Lesson Editor.
- Do not weaken security to make tests pass.
- Do not make private content public to simplify access.
- Do not remove permissions because they are inconvenient.
- Do not modify old Flyway migrations casually.
- Do not add duplicate APIs for the same concept.
- Do not copy-paste business logic between editors.
- Do not use arbitrary delays as a primary synchronization mechanism.
- Do not suppress errors without root-cause analysis.
- Do not change backend API contracts for a frontend-only bug.
- Do not expose sensitive data in logs.

## Always do this

- Read the code.
- Trace the data flow.
- Check tests.
- Check migrations.
- Check authorization.
- Preserve existing working behavior.
- Prefer minimal changes.
- Add regression coverage.
- Explain root cause.
- Verify the diff.

---

# 74. Architecture decision hierarchy

When conflicting information exists, use this priority:

```text
1. Current production/source code
2. Current database schema + latest migrations
3. Current automated tests
4. Current API contracts
5. Explicit current task requirements
6. This AGENT/knowledge document
7. Historical discussions / old proposals
```

This document contains historical decisions, so **do not treat every old proposal as current implementation**.

---

# 75. How to approach a new SchoolPoint task

Use this sequence:

```text
TASK
 ↓
Identify module
 ↓
Search exact implementation
 ↓
Trace frontend → API → service → repository → DB
 ↓
Identify authorization boundary
 ↓
Read related tests
 ↓
Read relevant migrations
 ↓
Find existing patterns
 ↓
Implement minimal change
 ↓
Add regression test
 ↓
Run targeted validation
 ↓
Review diff
 ↓
Report:
  - root cause
  - changes
  - tests
  - remaining risks
```

---

# 76. Final engineering principles

The most important principles for SchoolPoint are:

### 1. Security is object-level, not only role-level

A permission does not automatically grant access to every object.

### 2. Content ownership matters

Draft/private lessons, documents, media, homework, and student work must respect ownership and visibility.

### 3. Preserve editor boundaries

```text
Lesson Editor ≠ Task Editor
```

### 4. Preserve working logic during UI redesign

Visual improvements should not silently change business behavior.

### 5. Flyway is part of the architecture

Database changes require explicit migrations and schema awareness.

### 6. Tests must model multiple users

Especially for authorization.

### 7. Use current source as truth

This document preserves knowledge, but code and tests determine reality.

### 8. Fix root causes

Do not hide symptoms.

### 9. Prefer simple domain models

Do not turn every entity into a giant abstraction.

### 10. Build SchoolPoint as an educational ecosystem

The goal is useful learning infrastructure, not a generic school administration system.

---

# 77. Quick reference

```text
PROJECT
SchoolPoint

BACKEND
Java
Spring Boot
Spring Security
Hibernate/JPA
PostgreSQL
Flyway
JWT

FRONTEND
React
TypeScript
Vite
MUI
React Query
Framer Motion

ROLES
SYSTEM_ADMIN
ADMINISTRATOR
TEACHER
STUDENT
PARENT

CONTENT
Education System
→ Program
→ Curriculum / Grade
→ Grade Subject
→ Topic
→ Section
→ Lesson
→ Activity
→ Question

ASSESSMENT
Question
QuestionVersion
QuestionOption
Quiz
QuizVersion

HOMEWORK
Homework
HomeworkItem
Archive/Restore
Reorder

TOPIC
Visibility:
PRIVATE
CLASS
SCHOOL
PUBLIC
RESTRICTED

Topic status:
DRAFT
PUBLISHED
ARCHIVED

SECURITY
Role/Permission + Object-level authorization

AUDIT
AuditRecord
AuditEventComposer
Hash chain
SHA-256

KEY RULE
Never assume a generic permission means access to every object.

KEY EDITOR RULE
Do not move Task Editor logic into Lesson Editor.

KEY DATABASE RULE
Do not casually rewrite applied Flyway migrations.

KEY TEST RULE
Test User A vs User B for protected objects.
```

---

## Agent instruction

When working on SchoolPoint, behave as a senior engineer joining an existing production codebase.

**Do not optimize for the number of changes. Optimize for correctness, security, maintainability, and preservation of existing behavior.**

Before making a change, establish:

```text
What is the current implementation?
What is the actual root cause?
What is the ownership/security boundary?
What existing pattern should be reused?
What tests prove the behavior?
What is the smallest safe change?
```

Then implement, test, and review the result.
