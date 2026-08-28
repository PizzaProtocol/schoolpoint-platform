# Homework

## Current Implementation

### Backend

**Entities:**
- `Homework` — 1:1 per lesson (unique partial index), status: DRAFT/ARCHIVED
- `HomeworkItem` — EXERCISE (→ Activity) or TEST (→ Quiz), with sort_order

**Services (CQRS):**
- HomeworkCommandService — create/update/delete/archive/restore/addItem/removeItem/reorder
- HomeworkQueryService — getByLesson/getById, enriches exercise items with difficulty/points/questionCount
- HomeworkAuditService — audit events for all operations
- HomeworkValidationService — precondition validation
- HomeworkItemReorderService — reorder via ReorderRequest

**Permissions (V144):**
HOMEWORK_VIEW, HOMEWORK_CREATE, HOMEWORK_EDIT, HOMEWORK_DELETE, HOMEWORK_ARCHIVE, HOMEWORK_RESTORE

Assigned to: CONTENT_MANAGER, ADMINISTRATOR, TEACHER

**API Endpoints:**
- GET /api/v1/lessons/{lessonId}/homework
- POST /api/v1/lessons/{lessonId}/homework
- GET /api/v1/homework/{homeworkId}
- PATCH /api/v1/homework/{homeworkId}
- DELETE /api/v1/homework/{homeworkId}
- POST /api/v1/homework/{homeworkId}/archive
- POST /api/v1/homework/{homeworkId}/restore
- POST /api/v1/homework/{homeworkId}/items
- DELETE /api/v1/homework/{homeworkId}/items/{itemId}
- PUT /api/v1/homework/{homeworkId}/items/reorder

### Frontend

**Location:** `features/content-studio/homework/`

**Components:**
- LessonHomeworkWorkspace (602 lines) — main workspace with inline editing, drag-and-drop reorder
- HomeworkItemRow — drag handle, type chip, difficulty chip, points
- AddHomeworkItemDialog — add exercise or test
- HomeworkStatusBadge — "Черновик" / "В архиве"

**Hooks:** useHomework (query), 7 mutations (create, update, delete, archive, restore, addItem, removeItem, reorder)

**Integration:** 5th tab in LessonDetailPage ("Домашнее задание")

### Status Workflow

```
DRAFT ←→ ARCHIVED
```

Only DRAFT can be edited. Only ARCHIVED can be restored.

### Tests

Backend: HomeworkQueryServiceTest, HomeworkValidationServiceTest
Frontend: AddHomeworkItemDialog.test.tsx, HomeworkItemRow.test.tsx, LessonHomeworkWorkspace.test.tsx

### Cross-Module Relationships

```
Lesson → 1:1 Homework → 1:N HomeworkItem
  EXERCISE → Activity → Exercise (library)
  TEST → QuizEntity
```

## Known Issues

- No known critical issues.
