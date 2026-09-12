# Exercise Creation, Editing, Question Management, Document Preview and PDF Export

## 1. Purpose

This document describes the complete Exercise creation, editing, question management, document preview, and PDF export subsystem in SchoolPoint. It covers the data model, services, controllers, frontend components, and renderer-service as they currently exist in the repository.

### What an Exercise Represents

An **Exercise** is a reusable library object in the content system. It is **not** tied to a single lesson. An Exercise lives in the Exercise Library and can be attached to one or more Activities (lessons) via the Activity system. Each Exercise contains Questions, which are the actual assessment items.

Key characteristics:
- Exercises have a unique `code` (e.g., `EXC-000123`), status lifecycle (`DRAFT` → `PUBLISHED` → `ARCHIVED`), and ownership (`schoolId`, `createdBy`).
- Exercises support multi-grade, multi-topic, and multi-tag associations via junction tables.
- Exercises are scoped to a school (multi-tenancy) or system-wide (`schoolId = null`).

### What a Question Represents

A **Question** is an assessment item owned by an Exercise. Questions use a **versioned content model**: `QuestionEntity` is the aggregate root, and `QuestionVersionEntity` holds the actual content (title, text, options, type). Each Question can have at most one `DRAFT` and one `PUBLISHED` version at any time.

Supported question types: `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_TEXT`, `NUMBER`, `INPUT`, `MATCHING`, `ORDERING`, `EXPRESSION`, `FILL_IN_BLANKS`, `FILL_GAPS`.

### What the Editor Does

The **Exercise Editor** (`ExerciseEditorPage.tsx`) provides a create/edit form for Exercise metadata and a question management section. Questions are created and edited via the **QuestionComposer** component, which supports all question types including inline math, fill-in-the-blanks, and structured INPUT content.

### What Preview Does

**Document Preview** (`DocumentPreview.tsx`) renders an `ExportDocument` (the canonical intermediate representation) into a paginated A4 preview inside an iframe using Paged.js. The user can switch between `TEACHER` (with correct answers) and `STUDENT` (without answers) views. Preview is purely client-side: HTML is rendered, Paged.js paginates, and the result is displayed in a dialog.

### What PDF Export Does

**PDF Export** sends the same HTML produced by the renderer to a server-side **renderer-service** which uses Playwright to generate a PDF. The renderer-service is a standalone Node.js/Express application that listens on port 3001.

### Difference Between Preview and PDF Generation

| Aspect | Preview | PDF Export |
|--------|---------|------------|
| Rendering | Client-side (iframe + Paged.js) | Server-side (Playwright headless Chromium) |
| Pagination | Paged.js in browser | Playwright `page.pdf()` with A4 format |
| Output | Visual preview in dialog | PDF file download |
| Data source | Same `ExportDocument` | Same `ExportDocument` |
| HTML generation | `renderToHtml()` | Same `renderToHtml()` |

---

## 2. High-Level Architecture

```mermaid
flowchart TD
    subgraph "Content Studio (Frontend)"
        EE[ExerciseEditorPage]
        QC[QuestionComposer]
        EP[ExercisesPage]
        LD[LessonEditorHeader]
    end

    subgraph "Exercise Domain (Backend)"
        EC[ExerciseController]
        QC2[QuestionBankController]
        ELC[ExerciseLibraryController]
        ESC[ExerciseCommandService]
        EQS[ExerciseQueryService]
        ELS[ExerciseLibraryService]
        QBS[QuestionBankService]
        QCS[QuestionCommandService]
        QVS[QuestionVersionService]
    end

    subgraph "Export Pipeline"
        DEC[DocumentExportController]
        DES[DocumentExportService]
        EES[ExerciseExportService]
        LES[LessonExportService]
        UDE[useDocumentExport hook]
        UPE[usePdfExport hook]
        DAPI[documentExportApi]
        HR[htmlRenderer]
        DP[DocumentPreview]
        EPB[ExportPdfButton]
    end

    subgraph "Renderer Service"
        RS[renderer-service /index.ts]
        PR[pdfRenderer.ts]
        CD[contentDisposition.ts]
        PW[Playwright Chromium]
    end

    subgraph "Data Model"
        EX[Exercise entity]
        QE[QuestionEntity]
        QVE[QuestionVersionEntity]
        QOE[QuestionOptionEntity]
        EGR[ExerciseGrade]
        ETP[ExerciseTopic]
        ETG[ExerciseTag]
    end

    EE --> EC
    EE --> QC2
    EP --> EC
    QC --> QC2
    LD --> DEC

    EC --> ESC
    EC --> EQS
    ELC --> ELS
    QC2 --> QBS
    QBS --> QCS
    QBS --> QVS

    DEC --> DES
    DES --> EES
    DES --> LES
    EES --> QE

    EE --> UDE
    EE --> UPE
    EE --> EPB
    LD --> UDE
    LD --> UPE

    DAPI --> DEC
    UDE --> DAPI
    UDE --> EES
    UPE --> HR
    UPE --> RS

    HR --> DP
    DP -.-> RS
    RS --> PR
    PR --> PW
    PW --> PR

    ESC --> EX
    EQS --> EX
    QCS --> QE
    QVS --> QVE
    QE --> QVE
    QVE --> QOE
    ELS --> EX
```

---

## 3. Data Model

### 3.1 Exercise Entity

**Table:** `exercise`
**File:** `backend/.../education/domain/model/Exercise.java`
**Extends:** `ContentBaseEntity` (provides `id`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`, `version`, `deletedAt`, `isDeleted`)

| Field | Type | Column | Notes |
|-------|------|--------|-------|
| `code` | `String` | `code` | UNIQUE, NOT NULL, length 50. Generated as `EXC-XXXXXX`. |
| `title` | `String` | `title` | NOT NULL, length 255 |
| `description` | `String` | `description` | TEXT, nullable |
| `exerciseType` | `ExerciseType` | `exercise_type` | NOT NULL. Values: `QUIZ`, `TASK`, `FLASHCARDS`, `GAME`, `SIMULATION` |
| `basePoints` | `Integer` | `base_points` | nullable |
| `status` | `ExerciseStatus` | `status` | NOT NULL. Values: `DRAFT`, `PUBLISHED`, `ARCHIVED` |
| `topicId` | `Long` | `topic_id` | nullable. Legacy single topic reference (plain ID, no FK). |
| `usageCount` | `Integer` | `usage_count` | NOT NULL, default 0. Tracks Activity references. |
| `estimatedTimeMinutes` | `Integer` | `estimated_time_minutes` | nullable |
| `schoolId` | `Long` | `school_id` | nullable. null = system-wide exercise. |
| `subjectId` | `Long` | `subject_id` | nullable |
| `purpose` | `String` | `purpose` | length 50, nullable |
| `language` | `String` | `language` | length 20, nullable |
| `visibilityScope` | `VisibilityScope` | `visibility_scope` | NOT NULL, default `PRIVATE`. Values: `PRIVATE`, `CLASS`, `SCHOOL`, `PUBLIC`, `RESTRICTED` |

**Relationship:** `@OneToMany` to `QuestionEntity` (`mappedBy = "exercise"`, LAZY, ordered by `sortOrder ASC, createdAt ASC`).

**Visibility predicate (in `ExerciseRepository`):**
- `DRAFT` exercises: owner-only
- Non-`DRAFT` `PRIVATE`: owner-only
- All other scopes: visible within school

### 3.2 Exercise ↔ ProgramGrade Junction

**Table:** `exercise_grades`
**File:** `backend/.../education/domain/model/ExerciseGrade.java`

| Field | Type | Constraints |
|-------|------|-------------|
| `id` | `Long` | PK, auto-generated |
| `exerciseId` | `Long` | NOT NULL |
| `programGradeId` | `Long` | NOT NULL |

**Unique constraint:** `(exercise_id, program_grade_id)`. Plain Long IDs — no JPA relationships.

### 3.3 Exercise ↔ Topic Junction

**Table:** `exercise_topics`
**File:** `backend/.../education/domain/model/ExerciseTopic.java`

| Field | Type | Constraints |
|-------|------|-------------|
| `id` | `Long` | PK, auto-generated |
| `exerciseId` | `Long` | NOT NULL |
| `topicId` | `Long` | NOT NULL |

**Unique constraint:** `(exercise_id, topic_id)`.

### 3.4 Exercise ↔ Tag Junction

**Table:** `exercise_tag`
**File:** `backend/.../education/domain/model/ExerciseTag.java`

| Field | Type | Constraints |
|-------|------|-------------|
| `id` | `Long` | PK, auto-generated |
| `exerciseId` | `Long` | NOT NULL |
| `tagId` | `UUID` | NOT NULL. References `TagEntity.id`. |

**Unique constraint:** `(exercise_id, tag_id)`.

### 3.5 QuestionEntity (Aggregate Root)

**Table:** `question`
**File:** `backend/.../assessment/domain/QuestionEntity.java`

| Field | Type | Notes |
|-------|------|-------|
| `id` | `UUID` | PK, manual assignment via `UUID.randomUUID()` |
| `createdBy` | `Long` | NOT NULL |
| `updatedBy` | `Long` | nullable |
| `currentVersion` | `Integer` | NOT NULL, default 0. Version number of latest version. |
| `publishedVersion` | `Integer` | nullable. Version number of the published version. |
| `snapshotId` | `UUID` | nullable. Set after snapshot capture. |
| `deletedAt` | `Instant` | nullable. Soft-delete. |
| `isDeleted` | `Boolean` | NOT NULL, default false |
| `createdAt` | `Instant` | NOT NULL |
| `updatedAt` | `Instant` | NOT NULL |
| `version` | `Long` | Optimistic lock |

**Relationships:**
- `@ManyToOne` → `Exercise` (`mappedBy` from Exercise side, `optional = true`)
- `@OneToMany` → `QuestionVersionEntity` (`CascadeType.ALL`, `orphanRemoval = true`, ordered by `versionNumber ASC`)

**Key domain methods:**
- `addNewVersion(...)` — Creates a DRAFT version. Enforces at most one DRAFT.
- `createDraftFromCurrent()` — Copies the current PUBLISHED version into a new DRAFT.
- `publishVersion(versionId)` — Archives existing PUBLISHED, promotes DRAFT to PUBLISHED.
- `archiveVersion(versionId)` — Transitions PUBLISHED → ARCHIVED.
- `changeExercise(exercise)` — Moves question to a different exercise.

### 3.6 QuestionVersionEntity (Content Holder)

**Table:** `question_version`
**File:** `backend/.../assessment/domain/QuestionVersionEntity.java`

| Field | Type | Notes |
|-------|------|-------|
| `id` | `UUID` | PK |
| `question` | `QuestionEntity` | `@ManyToOne(LAZY)` |
| `versionNumber` | `int` | NOT NULL, must be > 0 |
| `title` | `String` | NOT NULL, not blank |
| `questionText` | `String` | TEXT, NOT NULL |
| `explanation` | `String` | TEXT, nullable |
| `questionType` | `QuestionType` | NOT NULL |
| `difficultyLevel` | `int` | NOT NULL, range 1–5 |
| `points` | `int` | NOT NULL, default 10, must be > 0 |
| `xpReward` | `Integer` | nullable |
| `status` | `QuestionStatus` | NOT NULL. Values: `DRAFT`, `IN_REVIEW`, `PUBLISHED`, `ARCHIVED` |
| `contentScope` | `ContentScope` | NOT NULL. Values: `SYSTEM`, `SCHOOL`, `PRIVATE` |
| `contentJson` | `String` | JSONB, nullable. Structured content for INPUT/FILL_GAPS. |
| `answerFeedbackMode` | `AnswerFeedbackMode` | NOT NULL, default `IMMEDIATE` |

**Relationships:**
- `@ManyToMany` → `TagEntity` (join table: `question_version_tag`)
- `@OneToMany` → `QuestionOptionEntity` (`CascadeType.ALL`, `orphanRemoval = true`, ordered by `orderNumber ASC`)

**Publish validation (type-specific):**
- `SINGLE_CHOICE`: ≥2 options, exactly 1 correct
- `MULTIPLE_CHOICE`: ≥2 options, ≥1 correct
- `TRUE_FALSE`: exactly 2 options, exactly 1 correct
- `INPUT`: `contentJson` must be set, options must be empty
- `FILL_GAPS`: `contentJson` must be set
- `MATCHING`, `ORDERING`: Declared but rejected at validation ("not supported yet")

### 3.7 ExerciseReference (Immutable Snapshot)

**Table:** `exercise_references`
**File:** `backend/.../education/domain/model/ExerciseReference.java`

An immutable, frozen-in-time snapshot of an Exercise when attached to an Activity. The `snapshot` JSONB column stores an `ExerciseSnapshotV1` record and is annotated `updatable = false`. Deleting or archiving the source Exercise has **zero effect** on existing ExerciseReferences.

| Field | Type | Notes |
|-------|------|-------|
| `originalExerciseId` | `Long` | Provenance only, no FK |
| `activityId` | `Long` | NOT NULL, UNIQUE. 1:1 with Activity. |
| `capturedAt` | `Instant` | NOT NULL, updatable=false |
| `snapshotSchemaVersion` | `Integer` | NOT NULL |
| `snapshot` | `String` | JSONB, updatable=false |

### 3.8 ExerciseSnapshotV1 (JSONB Record)

**File:** `backend/.../education/domain/model/ExerciseSnapshotV1.java`

A Java `record` (NOT a JPA entity) that models the JSONB snapshot. Contains fully denormalized data: subject name, topic names, question content, options, stats. This ensures future renames/deletes in the Library do not affect existing Activity renders.

---

## 4. Backend Services

### 4.1 ExerciseCommandService

**File:** `backend/.../education/application/service/ExerciseCommandService.java`

Central write-side service for Exercise lifecycle. Methods: `create`, `update`, `publish`, `unpublish`, `archive`, `restore`, `restoreDeleted`, `delete`, `copy`, `incrementUsageCount`, `decrementUsageCount`.

Key behaviors:
- School context resolved via `SchoolContext`. System exercises (`schoolId == null`) require special permissions.
- DRAFT exercises can only be modified/deleted by their creator.
- Optimistic locking via `expectedVersion` on update.
- Grade/topic/tag synchronization uses diff-based add/remove logic.
- Copy clones the exercise with a "(копия)" suffix and copies all associations.

### 4.2 ExerciseQueryService

**File:** `backend/.../education/application/service/ExerciseQueryService.java`

Read-only service. Methods: `findAll`, `search`, `findByFilters`, `findById`, `toResponse`.

All queries resolve school context for visibility filtering. `findById` loads stats and all association sets (grades, topics, tags).

### 4.3 ExerciseLibraryService

**File:** `backend/.../education/application/service/ExerciseLibraryService.java`

Manages library-level associations independently: `getGradeIds`/`setGrades`, `getTopicIds`/`setTopics`, `getTagIds`/`setTags`. All use diff-based add/remove pattern.

### 4.4 ExerciseSnapshotFactory

**File:** `backend/.../education/application/service/ExerciseSnapshotFactory.java`

Creates immutable `ExerciseSnapshotV1` snapshots for Activity rendering. Denormalizes subject name, topic names, and question content. Uses `publishedVersion` (preferred) or `currentVersion` for questions.

### 4.5 QuestionBankService (Facade)

**File:** `backend/.../assessment/application/service/QuestionBankService.java`

Entry-point service for Question operations. Delegates to `QuestionCommandService`, `QuestionQueryService`, `QuestionVersionService`, and `QuestionBulkService`. Key methods: `createQuestion`, `getQuestion`, `findByExerciseId`, `findAllByExerciseId`, `updateQuestionVersion`, `createNewVersion`, `publishVersion`, `archiveVersion`, `deleteQuestion`, `bulkPublish`, `bulkArchive`, `bulkDelete`.

### 4.6 QuestionCommandService

**File:** `backend/.../assessment/application/service/QuestionCommandService.java`

Write-side service. Handles creation, update, exercise reassignment, and deletion with full validation, content processing, hierarchy resolution, audit, and authorization.

Key behaviors:
- FILL_GAPS: at most one per exercise (enforced).
- Hierarchy (subject/topic/chapter) resolved from Exercise ownership.
- System content protection: blocks modifications to system exercises unless authorized.

### 4.7 QuestionVersionService

**File:** `backend/.../assessment/application/service/QuestionVersionService.java`

Manages version lifecycle: `createNewVersion`, `publishVersion`, `archiveVersion`. Publish validates structured content for INPUT and FILL_GAPS types.

### 4.8 DocumentExportService (Orchestrator)

**File:** `backend/.../education/application/service/DocumentExportService.java`

Top-level orchestrator for document export. Two entry points:

- `getExerciseExportDocument(exerciseId, audience, currentUserId, questionIds?)` — Loads exercise, fetches questions via `QuestionBankService.findAllByExerciseId()`, optionally filters by requested `questionIds` (validates they belong to the exercise), delegates to `ExerciseExportService.toExportDocument()`.
- `getLessonExportDocument(lessonId, topicId, audience, currentUserId)` — Uses `LessonAccessGuard` for access. Document resolution: (1) Published version, (2) Draft version (owner only), (3) Empty document fallback. Delegates to `LessonExportService.toExportDocument()`.

### 4.9 ExerciseExportService

**File:** `backend/.../education/application/service/ExerciseExportService.java`

Pure transformation service. Maps Exercise + Questions → `ExportDocumentResponse.ExerciseDocument`.

**Audience-aware version selection:**
- `STUDENT`: prefers `publishedVersion`, then `currentVersion`
- `TEACHER`: prefers `currentVersion`, then `publishedVersion`

**Question type mapping:**
| QuestionType | Export Type | Answer Data (TEACHER only) |
|-------------|-------------|---------------------------|
| `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `TRUE_FALSE` | `ChoiceQuestion` | `correctIndices` |
| `SHORT_TEXT`, `NUMBER`, `EXPRESSION` | `OpenQuestion` | `correctAnswer` (first option text) |
| `INPUT`, `FILL_IN_BLANKS`, `FILL_GAPS` | `InputQuestion` | `correctAnswersByPlaceholder` |
| `MATCHING` | `MatchingQuestion` | `correctPairs` |
| `ORDERING` | `OrderingQuestion` | `correctOrder` |

### 4.10 LessonExportService

**File:** `backend/.../education/application/service/LessonExportService.java`

Pure transformation service. Converts lesson document JSON (block-based) → `ExportDocumentResponse.LessonDocument`.

Supported block types: `TEXT`, `HEADING`, `QUOTE`, `CALLOUT`, `DIVIDER`, `MATH`, `YOUTUBE`, `IMAGE`, `FILE`. Unsupported: `ACTIVITY_REFERENCE`, `QUESTION_REFERENCE`, `DRAWING` (throw `UnsupportedOperationException`).

`STUDENT` audience excludes `CALLOUT` blocks (teacher notes).

---

## 5. Export DTOs

All DTOs are in `backend/.../education/application/dto/export/`. They use Java sealed interfaces with `@JsonTypeInfo` discriminator properties.

### 5.1 ExportDocumentResponse

```java
sealed interface ExportDocumentResponse {
    record ExerciseDocument(String title, String description, String exerciseType,
        List<ExportQuestionResponse> questions) implements ExportDocumentResponse {}
    record LessonDocument(String title,
        List<ExportLessonBlockResponse> blocks) implements ExportDocumentResponse {}
}
```

JSON discriminator: `kind` = `"exercise"` | `"lesson"`.

### 5.2 ExportQuestionResponse

Five variants, all with `(type, id, index, content)`:

| Variant | JSON `type` | Answer fields (TEACHER only) |
|---------|-------------|------------------------------|
| `ChoiceQuestion` | `"choice"` | `options: List<ChoiceOption>`, `correctIndices: List<Integer>` |
| `OpenQuestion` | `"open"` | `correctAnswer: String` |
| `InputQuestion` | `"input"` | `inputFields: List<InputField>`, `correctAnswersByPlaceholder: Map<String,String>` |
| `MatchingQuestion` | `"matching"` | `pairs: List<MatchingPair>`, `correctPairs: List<CorrectPair>` |
| `OrderingQuestion` | `"ordering"` | `items: List<OrderingItem>`, `correctOrder: List<String>` |

All answer fields are `@JsonInclude(NON_NULL)` — absent for `STUDENT` audience.

### 5.3 ExportLessonBlockResponse

Nine variants: `TextBlock`, `HeadingBlock`, `QuoteBlock`, `CalloutBlock`, `DividerBlock`, `MathBlock`, `YoutubeBlock`, `ImageBlock`, `FileBlock`.

### 5.4 ExportInlineNodeResponse

Five variants: `ExportTextInline`, `ExportLinkInline`, `ExportMathInline`, `ExportHighlightInline`, `ExportInputInline`.

Marks: `SimpleMark`, `TextColorMark`, `FontSizeMark`.

### 5.5 ExportAudience

```java
enum ExportAudience { STUDENT, TEACHER }
```

---

## 6. Frontend Architecture

### 6.1 Exercise Types

**File:** `frontend/src/features/content-studio/exercises/types/Exercise.ts`

```typescript
type ExerciseType = 'QUIZ' | 'TASK' | 'FLASHCARDS' | 'GAME' | 'SIMULATION';
type ExerciseStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

interface Exercise {
  id: number; code: string; title: string; description?: string | null;
  exerciseType: ExerciseType; basePoints: number | null;
  estimatedTimeMinutes: number | null; status: ExerciseStatus;
  topicId: number | null; schoolId: number | null; subjectId: number | null;
  purpose: string | null; language: string | null; visibilityScope: string | null;
  usageCount: number; questionsCount: number; totalPoints: number;
  averageDifficultyLevel: number | null;
  gradeIds: number[]; topicIds: number[]; tagIds: string[];
  createdAt: string; updatedAt: string; version: number;
}
```

### 6.2 Question Types

**File:** `frontend/src/features/content-studio/questions/types/Question.ts`

```typescript
type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' |
  'SHORT_TEXT' | 'NUMBER' | 'INPUT' | 'MATCHING' | 'ORDERING' |
  'EXPRESSION' | 'FILL_IN_BLANKS' | 'FILL_GAPS';

interface QuestionResponse {
  id: string; createdBy: number; exerciseId: number | null;
  currentVersion: QuestionVersionResponse | null;
  publishedVersion: QuestionVersionResponse | null;
  snapshotId: string | null;
  createdAt: string; updatedAt: string; version: number;
  versions: QuestionVersionResponse[];
}

interface QuestionVersionResponse {
  id: string; versionNumber: number; title: string; questionText: string;
  explanation: string; questionType: QuestionType;
  difficultyLevel: number; points: number; xpReward: number | null;
  status: QuestionStatus; contentScope: string;
  subjectId: number | null; topicId: number | null; chapterId: number | null;
  version: number; tags: TagResponse[]; options: QuestionOption[];
  content: InputQuestionContent | null;
  answerFeedbackMode: AnswerFeedbackMode; createdAt: string;
}
```

Content blocks for INPUT/FILL_GAPS questions:

```typescript
type ContentBlock = TextContentBlock | MathContentBlock | AnswerPlaceholderContentBlock | ImageContentBlock;

interface InputQuestionContent {
  content: InputContentElement[];  // { type: 'TEXT'|'MATH'|'INPUT', value?, id? }
  inputs: InputDefinition[];      // { id, inputType, correctAnswers, caseSensitive, ... }
}
```

### 6.3 ExerciseEditorPage

**File:** `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx`

Two modes: `isCreateMode` (URL = `/content/exercises/new`) and edit mode (URL = `/content/exercises/:id/edit`).

**Export/Preview integration:**
```typescript
const [previewOpen, setPreviewOpen] = useState(false);
const [previewAudience, setPreviewAudience] = useState<ExportAudience>('TEACHER');
const [selectionMode, setSelectionMode] = useState(false);
const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
const documentExport = useDocumentExport({ kind: 'exercise', audience: previewAudience });
const pdfExport = usePdfExport();
```

**Export flow:**
1. User clicks `ExportPdfButton` with an `(audience, scope)` pair.
2. `handleExportPdf` calls `documentExport.fetchExerciseForExport(exerciseId, audience, questionIds)`.
3. If `scope === 'selected'`, only `selectedQuestionIds` are sent as `questionIds`.
4. The returned `ExportDocument` is passed to `pdfExport.exportPdf(doc, title)`.
5. `usePdfExport` calls `renderToHtml(doc)` → POSTs to `${RENDERER_SERVICE_URL}/render/pdf` → downloads PDF blob.

**Question selection workflow:**
- Toggle selection mode via "Выбрать вопросы" button.
- Checkbox per question row. "Выбрать все" / "Снять выбор" bulk actions.
- Selection count displayed as chip.
- Selection state is ephemeral — does not affect autosave or undo/redo.
- Backend validates that requested `questionIds` belong to the exercise.

### 6.4 QuestionComposer

**File:** `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx`

Full question editor supporting all question types. Key features:
- Content block editor (text, math, answer placeholders) for INPUT/FILL_GAPS types.
- Choice options editor for SINGLE_CHOICE/MULTIPLE_CHOICE/TRUE_FALSE.
- Fill-gaps inline editor (`FillGapsInlineEditor.tsx`) with gap creation via text selection.
- Math support via KaTeX.
- Inline answer blanks for INPUT questions.
- Version management (create new version, publish, archive).

### 6.5 ExercisesPage (Library List)

**File:** `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx`

Paginated list with filters (search, type, status, subject). Bulk selection and delete. Attach-to-lesson action.

### 6.6 React Query Hooks

**File:** `frontend/src/features/content-studio/exercises/hooks/useExercises.ts`

All CRUD operations + association management:
- Queries: `useExercises`, `useExercise`, `useExerciseGrades`, `useExerciseTopics`, `useExerciseTags`
- Mutations: `useCreateExercise`, `useUpdateExercise`, `useDeleteExercise`, `usePublishExercise`, `useUnpublishExercise`, `useArchiveExercise`, `useRestoreExercise`, `useCopyExercise`, `useBulkDeleteExercise`, `useRestoreDeletedExercise`, `useSetExerciseGrades`, `useSetExerciseTopics`, `useSetExerciseTags`

### 6.7 API Client

**File:** `frontend/src/features/content-studio/exercises/api/exercises.api.ts`

All endpoints match the backend `ExerciseController`:
- `list(filters)`, `getById(id)`, `create(data)`, `update(id, data)`, `delete(id)`
- `publish(id)`, `unpublish(id)`, `archive(id)`, `restore(id)`, `copy(id)`, `restoreDeleted(id)`
- `getGrades(id)`, `setGrades(id, gradeIds)`, `getTopics(id)`, `setTopics(id, topicIds)`, `getTags(id)`, `setTags(id, tagIds)`

---

## 7. Document Export Pipeline (Frontend)

### 7.1 ExportDocument Types

**File:** `frontend/src/features/document-export/types/ExportDocument.ts`

The canonical intermediate representation. Two top-level variants:

```typescript
type ExportDocument = ExportExerciseDocument | ExportLessonDocument;

interface ExportExerciseDocument {
  kind: 'exercise'; title: string; description?: string;
  exerciseType: string; questions: ExportQuestion[];
}

interface ExportLessonDocument {
  kind: 'lesson'; title: string; blocks: ExportLessonBlock[];
}
```

Question types: `ExportChoiceQuestion`, `ExportOpenQuestion`, `ExportInputQuestion`, `ExportMatchingQuestion`, `ExportOrderingQuestion`. All have audience-gated answer fields (absent for STUDENT).

### 7.2 Two Data Paths

1. **Client-side mapping** (legacy): Editor state → `exerciseMapper`/`lessonMapper` → `ExportDocument`.
2. **Backend API** (preferred): `documentExportApi` → `GET /api/v1/exercises/{id}/export-document?audience=...&questionIds=...` → `ExportDocument`.

### 7.3 htmlRenderer

**File:** `frontend/src/features/document-export/renderer/htmlRenderer.ts`

`renderToHtml(doc: ExportDocument): string` — Generates a complete, self-contained HTML page with:
- Inline CSS (`DOCUMENT_EXPORT_STYLES` + `KATEX_CSS_INLINED`)
- `<div class="export-root">` containing rendered body
- HTML escaping, URL scheme validation (http/https/mailto only), CSS color validation
- YouTube blocks rendered as safe placeholders (no external iframes)
- Images must be `data:` URIs

### 7.4 DocumentPreview

**File:** `frontend/src/features/document-export/components/DocumentPreview.tsx`

MUI Dialog at 85vh height, 210mm preview container width. Internal state machine:

```
idle → loading → paginating → success | error
```

Pipeline:
1. Render HTML via `renderToHtml(doc)`
2. Write into iframe via `document.open()/write()/close()`
3. Wait for iframe readiness, fonts, images
4. Inject `PagedConfig = { auto: false }` then load `paged.polyfill.js` inside iframe
5. Create `Paged.Previewer()` and call `preview()`
6. After pagination: hide source content, calculate height from `.pagedjs_pages`, resize iframe

UI: ToggleButtonGroup for TEACHER/STUDENT audience switch. Download PDF button.

### 7.5 ExportPdfButton

**File:** `frontend/src/features/document-export/components/ExportPdfButton.tsx`

Split-button with dropdown menu:
1. All questions, Student (default main click)
2. All questions, Teacher
3. Selected questions, Student (disabled if no selection)
4. Selected questions, Teacher (disabled if no selection)

### 7.6 useDocumentExport Hook

**File:** `frontend/src/features/document-export/hooks/useDocumentExport.ts`

Two paths:
- `generateFromExercise(exercise, questions)` — Client-side mapping via `exerciseMapper`.
- `fetchExerciseForExport(exerciseId, audience, questionIds?)` — Backend API call, returns `ExportDocument`.

### 7.7 usePdfExport Hook

**File:** `frontend/src/features/document-export/hooks/usePdfExport.ts`

1. `renderToHtml(doc)` → HTML string
2. POST `{ html, filename }` to `${RENDERER_SERVICE_URL}/render/pdf`
3. Authorization: `Bearer ${localStorage.getItem('access_token')}`
4. PDF blob → object URL → browser download via `<a>` click

Progress tracking: 0 (start) → 30 (HTML rendered) → 80 (server responded) → 100 (downloaded).

### 7.8 Asset Resolver

**File:** `frontend/src/features/document-export/assetResolver.ts`

`resolveAssetToDataUrl(assetRef: string): Promise<string>` — Resolves asset references to `data:` URIs.

Two categories:
1. **Static assets** — Paths matching `/assets/third-party/fluent-emoji/<variant>/<file>.png`. Fetched directly.
2. **Authenticated assets** — UUID v4 strings. Fetched via `GET /api/v1/assets/{uuid}/download` with Bearer token.

Security: 10 MB max, allowed MIME types (png, jpeg, gif, webp), UUID v4 validation.

### 7.9 Document Export CSS

**File:** `frontend/src/features/document-export/styles/documentExport.css.ts`

Key sections:
- `@page` — A4 size, 15/18/25/18mm margins, page counter in footer
- Document structure, headings, block types, callout, math, images
- Exercise-specific: `.questions-list`, `.question` (break-inside avoid), `.choice-options`, `.correct` (green), `.answer-blank`, `.matching-pairs`, `.ordering-items`
- Paged.js overrides: force `display: block !important`, kill flex/grid, reset margins

---

## 8. Renderer Service

### 8.1 Overview

**Directory:** `renderer-service/`
**Type:** Standalone Node.js/Express application
**Dependencies:** Express, CORS, Playwright, dotenv
**Port:** 3001 (default, configurable via `PORT` env)

### 8.2 Entry Point

**File:** `renderer-service/src/index.ts`

- CORS: configurable origins via `CORS_ORIGINS` env (default: `http://localhost:3000,http://localhost:5173`)
- JSON body limit: 10 MB
- Concurrency limit: `MAX_CONCURRENT` env (default: 3). Returns 429 when exceeded.
- `GET /health` → `{ status: 'ok', service: 'renderer-service' }`
- `POST /render/pdf` → PDF generation endpoint

### 8.3 PDF Renderer

**File:** `renderer-service/src/pdfRenderer.ts`

- Playwright Chromium, headless mode, `--no-sandbox`
- Singleton browser instance, reconnected if disconnected
- `RENDER_TIMEOUT = 30_000` ms (30 seconds)
- `page.setContent(html, { waitUntil: 'networkidle' })`
- Waits for Paged.js to finish (`.pagedjs_page` selector check)
- 500ms delay for final render
- `page.pdf({ format: 'A4', margin: { top: '20mm', right: '18mm', bottom: '25mm', left: '18mm' }, printBackground: true, preferCSSPageSize: true })`
- Page closed in `finally` block

### 8.4 Content-Disposition

**File:** `renderer-service/src/contentDisposition.ts`

RFC 6266 / RFC 5987 compliant:
- ASCII-safe `filename` fallback (non-ASCII stripped)
- `filename*=UTF-8''...` parameter for Unicode names
- Control character / CR/LF stripping (header injection prevention)
- Sanitization: leading/trailing dots and spaces removed

---

## 9. Backend Controllers

### 9.1 ExerciseController

**Base path:** `/api/v1/exercises`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/` | `EXERCISE_VIEW` | List with search, filters, pagination |
| GET | `/{id}` | `EXERCISE_VIEW` | Get by ID |
| POST | `/` | `EXERCISE_CREATE` | Create |
| PUT | `/{id}` | `EXERCISE_EDIT` | Update (with `expectedVersion`) |
| POST | `/{id}/publish` | `EXERCISE_PUBLISH` | Publish |
| POST | `/{id}/unpublish` | `EXERCISE_PUBLISH` | Unpublish |
| POST | `/{id}/archive` | `EXERCISE_ARCHIVE` | Archive |
| POST | `/{id}/restore` | `EXERCISE_ARCHIVE` | Restore from archive |
| POST | `/{id}/restore-deleted` | `EXERCISE_RESTORE` | Restore soft-deleted |
| DELETE | `/{id}` | `EXERCISE_DELETE` | Soft delete |
| POST | `/{id}/copy` | `EXERCISE_CREATE` | Copy |

### 9.2 QuestionBankController

**Base path:** `/api/v1/questions`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/` | `QUESTION_VIEW` | Search with filters, pagination (max 100) |
| GET | `/{id}` | `QUESTION_VIEW` | Get by ID |
| GET | `/{id}/versions` | `QUESTION_VIEW` | Version history |
| GET | `/{id}/versions/{n}` | `QUESTION_VIEW` | Specific version |
| POST | `/` | `QUESTION_CREATE` | Create |
| PUT | `/{qid}/versions/{vid}` | `QUESTION_EDIT` | Update version |
| POST | `/{id}/versions` | `QUESTION_EDIT` | Create new version |
| POST | `/{qid}/versions/{vid}/publish` | `QUESTION_PUBLISH` | Publish version |
| POST | `/{qid}/versions/{vid}/archive` | `QUESTION_PUBLISH` | Archive version |
| PATCH | `/{id}/exercise` | `QUESTION_EDIT` | Change exercise |
| DELETE | `/{id}` | `QUESTION_DELETE` | Soft delete |
| POST | `/bulk/publish` | `QUESTION_PUBLISH` | Bulk publish |
| POST | `/bulk/archive` | `QUESTION_PUBLISH` | Bulk archive |
| POST | `/bulk/delete` | `QUESTION_DELETE` | Bulk delete |

### 9.3 DocumentExportController

**Base path:** `/api/v1`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/exercises/{id}/export-document` | `EXERCISE_VIEW` | Export exercise as document. Query: `audience` (default STUDENT), `questionIds` (optional) |
| GET | `/lessons/{id}/export-document` | `LESSON_VIEW` | Export lesson as document. Query: `topicId` (required), `audience` (default STUDENT) |

### 9.4 ExerciseLibraryController

**Base path:** `/api/v1/exercises/{exerciseId}`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/grades` | `EXERCISE_VIEW` | Get grade IDs |
| PUT | `/grades` | `EXERCISE_EDIT` | Set grades |
| GET | `/topics` | `EXERCISE_VIEW` | Get topic IDs |
| PUT | `/topics` | `EXERCISE_EDIT` | Set topics |
| GET | `/tags` | `EXERCISE_VIEW` | Get tag UUIDs |
| PUT | `/tags` | `EXERCISE_EDIT` | Set tags |

---

## 10. Authorization and Security

### 10.1 Permission Model

Exercise operations use `@PreAuthorize` at the controller level:
- `EXERCISE_VIEW`, `EXERCISE_CREATE`, `EXERCISE_EDIT`, `EXERCISE_PUBLISH`, `EXERCISE_ARCHIVE`, `EXERCISE_DELETE`, `EXERCISE_RESTORE`
- System exercises: `EXERCISE_SYSTEM_CREATE`, `EXERCISE_SYSTEM_EDIT`, `EXERCISE_SYSTEM_DELETE`

Question operations:
- `QUESTION_VIEW`, `QUESTION_CREATE`, `QUESTION_EDIT`, `QUESTION_PUBLISH`, `QUESTION_DELETE`

Export operations:
- Exercise export: `EXERCISE_VIEW`
- Lesson export: `LESSON_VIEW`

### 10.2 Object-Level Authorization

- DRAFT exercises: only creator can modify/delete
- System exercises: require system permissions
- ExerciseLibraryService: checks read visibility before returning associations
- DocumentExportService: exercise export checks visibility; lesson export uses `LessonAccessGuard`
- Selected question IDs validated against the exercise (ownership check)

### 10.3 Visibility Enforcement

- `ExerciseRepository.VISIBILITY_PREDICATE`: DRAFT/private → owner-only; others → school-wide
- `ExerciseQueryService`: resolves school context and current user for all queries
- `DocumentExportService`: uses visibility-aware exercise lookup

### 10.4 Export Audience Security

- Answer correctness data (`correctIndices`, `correctAnswer`, `correctAnswersByPlaceholder`, `correctPairs`, `correctOrder`) is only populated for `TEACHER` audience.
- `@JsonInclude(NON_NULL)` ensures these fields are absent (not null) for `STUDENT`.
- Frontend preview: audience toggle is a UI control; backend is authoritative.

### 10.5 Renderer Service Security

- CORS restricted to configured origins
- HTML size limit: 10 MB (both body parser and explicit check)
- Concurrency limit prevents resource exhaustion
- No authentication check on renderer-service (auth is frontend→renderer via Bearer token passthrough)
- Renderer-service does not have access to backend APIs — it only receives pre-rendered HTML
- Arbitrary network requests from rendered HTML are blocked by Playwright's `networkidle` wait and the renderer-service not having backend credentials

---

## 11. Database Migrations

Key migrations (all in `backend/src/main/resources/db/migration/`):

| Migration | Description |
|-----------|-------------|
| `V152` | Add `exercise_id` to question table |
| `V154` | Backfill question exercise_id |
| `V155` | Question FK, drop exercise content |
| `V156` | Question exercise_id NOT NULL |
| `V158` | Drop exercise difficulty column |
| `V159` | Add school_id to exercise |
| `V160` | Create exercise_code_seq sequence |
| `V161` | Exercise code partial unique index |
| `V163` | Add answer_feedback_mode |
| `V164` | Seed exercise system permissions |
| `V165` | Grant exercise permissions to content_manager |
| `V168` | Add exercise subject/purpose/language/visibility |
| `V169` | Create exercise_grades table |
| `V170` | Create exercise_topics table |
| `V171` | Create exercise_tag table |
| `V172` | Backfill exercise subject_id |
| `V173` | Backfill exercise topics |
| `V174` | Create exercise_references table |
| `V177` | Add id columns to exercise junction tables |

---

## 12. Complete Data Flow

### Exercise Creation

```
ExerciseEditorPage (form state)
  → useCreateExercise mutation
    → POST /api/v1/exercises
      → ExerciseCommandService.create()
        → ExerciseRepository.save()
        → Returns ExerciseResponse
```

### Question Creation

```
QuestionComposer (form state)
  → POST /api/v1/questions
    → QuestionBankService.createQuestion()
      → QuestionCommandService.createQuestion()
        → Validates exercise exists, not deleted
        → Creates QuestionEntity + first QuestionVersionEntity (DRAFT)
        → Records audit event
        → Returns QuestionResponse
```

### Question Update

```
QuestionComposer (form state)
  → PUT /api/v1/questions/{qid}/versions/{vid}
    → QuestionBankService.updateQuestionVersion()
      → QuestionCommandService.updateQuestionVersion()
        → Only DRAFT versions modifiable
        → Optimistic locking via expectedVersion
        → Clears and re-applies options/content/tags
        → Returns QuestionResponse
```

### Document Preview (Exercise)

```
ExerciseEditorPage
  → useDocumentExport.fetchExerciseForExport(exerciseId, audience, questionIds?)
    → GET /api/v1/exercises/{id}/export-document?audience=TEACHER&questionIds=[...]
      → DocumentExportService.getExerciseExportDocument()
        → ExercisePersistencePort.findByIdAndSchoolId() (visibility check)
        → QuestionBankService.findAllByExerciseId()
        → Optionally filters by questionIds (validates ownership)
        → ExerciseExportService.toExportDocument()
          → Maps Exercise + Questions → ExportDocumentResponse.ExerciseDocument
          → Audience-aware: STUDENT skips correct answers
    → Returns ExportDocument (JSON)
  → renderToHtml(doc) → HTML string
  → DocumentPreview (iframe)
    → Writes HTML into iframe
    → Loads paged.polyfill.js
    → Paged.Previewer().preview()
    → Paginated A4 preview
```

### PDF Export (Exercise)

```
ExerciseEditorPage
  → ExportPdfButton.onExport(audience, scope)
    → handleExportPdf(audience, scope)
      → documentExport.fetchExerciseForExport(exerciseId, audience, questionIds)
        → (Same as preview: GET /api/v1/exercises/{id}/export-document)
      → pdfExport.exportPdf(doc, title)
        → renderToHtml(doc) → HTML string
        → POST http://localhost:3001/render/pdf
          body: { html, filename }
          headers: { Authorization: Bearer <token> }
        → renderer-service
          → renderPdf(html)
            → Playwright: page.setContent(html)
            → Wait for Paged.js pagination
            → page.pdf({ format: 'A4', ... })
            → Returns PDF Buffer
          → Content-Disposition header (RFC 5987)
          → Returns PDF
        → Blob → object URL → browser download
```

### Lesson Export

```
LessonEditorHeader
  → useDocumentExport.fetchLessonForExport(lessonId, audience, topicId)
    → GET /api/v1/lessons/{id}/export-document?topicId=X&audience=TEACHER
      → DocumentExportService.getLessonExportDocument()
        → LessonAccessGuard.requireLessonReadable()
        → Document resolution: published → draft (owner) → empty
        → LessonExportService.toExportDocument()
          → Maps lesson blocks → ExportDocumentResponse.LessonDocument
          → STUDENT audience: excludes CALLOUT blocks
    → Returns ExportDocument
  → (Same HTML → Preview / PDF pipeline as exercise)
```

---

## 13. Known Limitations

1. **MATCHING and ORDERING question types** are declared in the enum but rejected at publish validation ("not supported yet").

2. **CLASS and RESTRICTED visibility scopes** are treated as SCHOOL-level in the current implementation. No class-level or restricted ACL exists.

3. **Lesson block types** `ACTIVITY_REFERENCE`, `QUESTION_REFERENCE`, and `DRAWING` are not supported in export (throw `UnsupportedOperationException`).

4. **Asset resolver**: The backend `MediaAssetController.download()` expects `Long assetId` but the frontend sends UUID strings, causing 400 errors for authenticated assets. Documented in `assetResolver.ts` comments.

5. **ExerciseReference snapshot immutability** is enforced at the JPA level (`updatable = false`) but not at the application level (no mutation methods exist).

6. **Renderer-service** does not perform authentication — it trusts the frontend to send only authorized requests. The Bearer token is forwarded but not validated by the renderer.

---

## 14. File Reference

### Backend

| Area | Key Files |
|------|-----------|
| Exercise entity | `backend/.../education/domain/model/Exercise.java` |
| Exercise associations | `ExerciseGrade.java`, `ExerciseTopic.java`, `ExerciseTag.java` |
| Exercise snapshot | `ExerciseReference.java`, `ExerciseSnapshotV1.java` |
| Question entities | `QuestionEntity.java`, `QuestionVersionEntity.java`, `QuestionOptionEntity.java` |
| Exercise services | `ExerciseCommandService.java`, `ExerciseQueryService.java`, `ExerciseLibraryService.java`, `ExerciseSnapshotFactory.java` |
| Question services | `QuestionBankService.java`, `QuestionCommandService.java`, `QuestionQueryService.java`, `QuestionVersionService.java` |
| Export services | `DocumentExportService.java`, `ExerciseExportService.java`, `LessonExportService.java` |
| Export DTOs | `backend/.../dto/export/` (6 files) |
| Controllers | `ExerciseController.java`, `QuestionBankController.java`, `DocumentExportController.java`, `ExerciseLibraryController.java` |
| Repositories | `ExerciseRepository.java`, `ExerciseGradeRepository.java`, `ExerciseTopicRepository.java`, `ExerciseTagRepository.java`, `AssessmentQuestionRepository.java` |
| Migrations | `V152`–`V177` (exercise/question related) |

### Frontend

| Area | Key Files |
|------|-----------|
| Exercise types | `frontend/.../exercises/types/Exercise.ts` |
| Exercise API | `frontend/.../exercises/api/exercises.api.ts` |
| Exercise hooks | `frontend/.../exercises/hooks/useExercises.ts`, `exerciseKeys.ts` |
| Exercise pages | `ExerciseEditorPage.tsx`, `ExercisesPage.tsx` |
| Question types | `frontend/.../questions/types/Question.ts` |
| Question composer | `QuestionComposer.tsx`, `FillGapsInlineEditor.tsx`, `makeGap.ts` |
| Document export types | `frontend/.../document-export/types/ExportDocument.ts` |
| Document export API | `frontend/.../document-export/api/documentExportApi.ts` |
| Document export hooks | `useDocumentExport.ts`, `usePdfExport.ts` |
| Document export components | `DocumentPreview.tsx`, `ExportPdfButton.tsx` |
| HTML renderer | `htmlRenderer.ts`, `cleanHtmlForPagedJs.ts`, `katexFontsInlined.ts` |
| Mappers | `exerciseMapper.ts`, `lessonMapper.ts` |
| Styles | `documentExport.css.ts` |
| Asset resolver | `assetResolver.ts` |

### Renderer Service

| File | Purpose |
|------|---------|
| `renderer-service/src/index.ts` | Express server, CORS, routes |
| `renderer-service/src/pdfRenderer.ts` | Playwright PDF generation |
| `renderer-service/src/contentDisposition.ts` | RFC 6266/5987 filename handling |
| `renderer-service/package.json` | Dependencies and scripts |
