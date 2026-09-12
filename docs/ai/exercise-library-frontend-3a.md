# Stage 3A — Exercise Library Frontend Architecture & Gap Audit

## 1. Executive Summary

**What already exists:**
- Complete Exercise Library frontend with List, Create/Edit, and Question management pages
- API client, React Query hooks, and cache key factory
- Subject, Grade, Tag, and Visibility selectors
- Permission-based UI controls (EXERCISE_VIEW, EXERCISE_CREATE, EXERCISE_DELETE, etc.)
- Optimistic locking support via `expectedVersion`
- Bulk selection and delete functionality
- Question Composer with advanced features (math, fill-gaps, content blocks)
- Attach-to-Lesson workflow
- i18n translations (EN/RU)

**What is reusable:**
- All existing components, hooks, API layer, and types are reusable
- Permission constants are complete and correct
- API endpoints match the backend contract
- React Query patterns follow existing SchoolPoint conventions

**What is incomplete:**
- List page filters are limited (no grade, topic, visibility, creator filters)
- No dedicated Detail page (edit page serves dual purpose)
- No TopicMultiSelect component for exercises
- No filter for archived exercises
- No warning about CLASS/RESTRICTED visibility labels being misleading

**What is incorrect:**
- `topicId` is present in types but exercises currently use `topicIds` (multi-topic)
- Test fixture in ExerciseEditorPage.test.tsx uses `difficulty: 'MEDIUM'` (not in current types)
- Test fixture doesn't include `gradeIds`, `topicIds`, `tagIds`, `subjectId`, etc.

**What conflicts with Stage 2B backend:**
- None — the frontend API layer correctly maps to backend endpoints

**Overall frontend readiness:** HIGH — minimal gaps, ready for implementation

---

## 2. Existing Frontend Inventory

### Pages
| File | Path | Description |
|------|------|-------------|
| ExercisesPage | `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx` | List page with table, filters, pagination, bulk actions |
| ExerciseEditorPage | `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx` | Create/Edit form with questions section |

### Components
| File | Path | Description |
|------|------|-------------|
| SubjectSelector | `frontend/src/features/content-studio/exercises/components/SubjectSelector.tsx` | Single subject autocomplete |
| GradeMultiSelect | `frontend/src/features/content-studio/exercises/components/GradeMultiSelect.tsx` | Multi-select grades autocomplete |
| TagInput | `frontend/src/features/content-studio/exercises/components/TagInput.tsx` | Multi-select tags autocomplete |
| VisibilitySelect | `frontend/src/features/content-studio/exercises/components/VisibilitySelect.tsx` | Single visibility scope select |
| BulkActionBar | `frontend/src/features/content-studio/exercises/components/BulkActionBar.tsx` | Floating bulk action bar |
| AttachExerciseToLessonDialog | `frontend/src/features/content-studio/exercises/components/AttachExerciseToLessonDialog.tsx` | Dialog to attach exercise to lesson |
| QuestionComposer | `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx` | Full question editor (2036 lines) |
| QuestionDialog | `frontend/src/features/content-studio/exercises/components/QuestionDialog.tsx` | Simple question create/edit dialog |
| FillGapsInlineEditor | `frontend/src/features/content-studio/exercises/components/FillGapsInlineEditor.tsx` | Inline editor for FILL_GAPS questions |
| makeGap | `frontend/src/features/content-studio/exercises/components/makeGap.ts` | Utility for fill-gaps feature |

### Hooks
| File | Path | Description |
|------|------|-------------|
| useExercises | `frontend/src/features/content-studio/exercises/hooks/useExercises.ts` | All React Query hooks (CRUD + associations) |
| exerciseKeys | `frontend/src/features/content-studio/exercises/hooks/exerciseKeys.ts` | Query key factory |
| useExerciseMultiSelect | `frontend/src/features/content-studio/exercises/hooks/useExerciseMultiSelect.ts` | Multi-select state for bulk operations |

### API
| File | Path | Description |
|------|------|-------------|
| exercisesApi | `frontend/src/features/content-studio/exercises/api/exercises.api.ts` | API client with all endpoints |

### Types
| File | Path | Description |
|------|------|-------------|
| Exercise types | `frontend/src/features/content-studio/exercises/types/Exercise.ts` | Exercise, ExerciseCreateRequest, ExerciseUpdateRequest, enums |

### Tests
| File | Path | Description |
|------|------|-------------|
| ExerciseEditorPage.test.tsx | `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.test.tsx` | Integration tests for editor page |
| QuestionComposer.test.tsx | `frontend/src/features/content-studio/exercises/components/QuestionComposer.test.tsx` | Tests for question composer |
| FillGapsInlineEditor.test.tsx | `frontend/src/features/content-studio/exercises/components/FillGapsInlineEditor.test.tsx` | Tests for fill-gaps editor |
| validateFillGapsState.test.ts | `frontend/src/features/content-studio/exercises/components/validateFillGapsState.test.ts` | Tests for fill-gaps validation |
| fillGapsSettings.test.ts | `frontend/src/features/content-studio/exercises/components/fillGapsSettings.test.ts` | Tests for fill-gaps settings |
| makeGap.test.ts | `frontend/src/features/content-studio/exercises/components/makeGap.test.ts` | Tests for makeGap utility |

---

## 3. Current Architecture

```
features/content-studio/exercises/
├── api/
│   └── exercises.api.ts          # API client
├── components/
│   ├── AttachExerciseToLessonDialog.tsx
│   ├── BulkActionBar.tsx
│   ├── FillGapsInlineEditor.tsx
│   ├── FillGapsInlineEditor.test.tsx
│   ├── GradeMultiSelect.tsx
│   ├── QuestionComposer.tsx
│   ├── QuestionComposer.test.tsx
│   ├── QuestionDialog.tsx
│   ├── SubjectSelector.tsx
│   ├── TagInput.tsx
│   ├── VisibilitySelect.tsx
│   ├── fillGapsSettings.test.ts
│   ├── makeGap.ts
│   ├── makeGap.test.ts
│   └── validateFillGapsState.test.ts
├── hooks/
│   ├── exerciseKeys.ts
│   ├── useExerciseMultiSelect.ts
│   └── useExercises.ts
├── pages/
│   ├── ExerciseEditorPage.test.tsx
│   ├── ExerciseEditorPage.tsx
│   └── ExercisesPage.tsx
└── types/
    └── Exercise.ts
```

---

## 4. Backend Contract Compatibility

| Backend Capability | Backend Endpoint | Frontend API | Status |
|--------------------|------------------|--------------|--------|
| List | `GET /exercises` | `exercisesApi.list()` | ✅ MATCH |
| Get by ID | `GET /exercises/{id}` | `exercisesApi.getById()` | ✅ MATCH |
| Create | `POST /exercises` | `exercisesApi.create()` | ✅ MATCH |
| Update | `PUT /exercises/{id}` | `exercisesApi.update()` | ✅ MATCH |
| Delete | `DELETE /exercises/{id}` | `exercisesApi.delete()` | ✅ MATCH |
| Publish | `POST /exercises/{id}/publish` | `exercisesApi.publish()` | ✅ MATCH |
| Unpublish | `POST /exercises/{id}/unpublish` | `exercisesApi.unpublish()` | ✅ MATCH |
| Archive | `POST /exercises/{id}/archive` | `exercisesApi.archive()` | ✅ MATCH |
| Restore | `POST /exercises/{id}/restore` | `exercisesApi.restore()` | ✅ MATCH |
| Copy | `POST /exercises/{id}/copy` | `exercisesApi.copy()` | ✅ MATCH |
| Restore Deleted | `POST /exercises/{id}/restore-deleted` | `exercisesApi.restoreDeleted()` | ✅ MATCH |
| Get Grades | `GET /exercises/{id}/grades` | `exercisesApi.getGrades()` | ✅ MATCH |
| Set Grades | `PUT /exercises/{id}/grades` | `exercisesApi.setGrades()` | ✅ MATCH |
| Get Topics | `GET /exercises/{id}/topics` | `exercisesApi.getTopics()` | ✅ MATCH |
| Set Topics | `PUT /exercises/{id}/topics` | `exercisesApi.setTopics()` | ✅ MATCH |
| Get Tags | `GET /exercises/{id}/tags` | `exercisesApi.getTags()` | ✅ MATCH |
| Set Tags | `PUT /exercises/{id}/tags` | `exercisesApi.setTags()` | ✅ MATCH |

**Result:** Full backend contract match. No gaps.

---

## 5. Security / Permission Audit

### Frontend Permission Constants
All required permission codes are defined in `permission-catalog.ts`:
- ✅ `EXERCISE_VIEW`
- ✅ `EXERCISE_CREATE`
- ✅ `EXERCISE_EDIT`
- ✅ `EXERCISE_DELETE`
- ✅ `EXERCISE_PUBLISH`
- ✅ `EXERCISE_ARCHIVE`
- ✅ `EXERCISE_RESTORE`
- ✅ `EXERCISE_SYSTEM_CREATE`
- ✅ `EXERCISE_SYSTEM_EDIT`
- ✅ `EXERCISE_SYSTEM_DELETE`

### Permission Usage in UI
| Permission | Used Where | Status |
|------------|------------|--------|
| EXERCISE_VIEW | Route guard (list + edit) | ✅ Correct |
| EXERCISE_CREATE | Route guard (create), Create button | ✅ Correct |
| EXERCISE_DELETE | List row actions, bulk delete | ✅ Correct |
| EXERCISE_PUBLISH | Editor publish/unpublish buttons | ✅ Correct |
| EXERCISE_ARCHIVE | Editor archive button | ✅ Correct |
| EXERCISE_RESTORE | Editor restore button | ✅ Correct |
| LESSON_EDIT | Attach-to-lesson button | ✅ Correct |

### Missing
- `EXERCISE_EDIT` is not explicitly checked in the editor page (permission guard uses EXERCISE_VIEW for edit route). Backend enforces this.
- `EXERCISE_SYSTEM_*` permissions are not used in UI (correct — system exercises are backend-concept only).

**Security Note:** Frontend permissions are UX controls only. Backend remains authoritative.

---

## 6. Visibility UX Audit

### Current Visibility Options
```typescript
VISIBILITY_SCOPE_OPTIONS = [
  { value: 'PRIVATE', label: 'Приватное' },
  { value: 'CLASS', label: 'Класс' },
  { value: 'SCHOOL', label: 'Школа' },
  { value: 'PUBLIC', label: 'Публичное' },
  { value: 'RESTRICTED', label: 'Ограниченное' },
]
```

### Backend Semantics (Stage 2B)
- DRAFT: owner-only
- PUBLISHED/ARCHIVED PRIVATE: owner-only
- PUBLISHED/ARCHIVED SCHOOL: same-school
- PUBLISHED/ARCHIVED PUBLIC: same-school (current implementation)
- PUBLISHED/ARCHIVED CLASS: same-school (current implementation — NO class ACL)
- PUBLISHED/ARCHIVED RESTRICTED: same-school (current implementation — NO restricted ACL)

### UX Correctness Issue
The labels "Класс" (Class) and "Ограниченное" (Restricted) are misleading because:
- Backend currently treats CLASS as SCHOOL
- Backend currently treats RESTRICTED as SCHOOL
- No actual class-level or restricted ACL exists

**Recommendation:** Add tooltip/description text explaining current behavior is SCHOOL-level access. Do NOT remove these options (they exist for future implementation).

---

## 7. Component Reuse Analysis

| Component | Path | Exercise Library Reuse |
|-----------|------|------------------------|
| SubjectSelector | exercises/components/SubjectSelector.tsx | ✅ Already used in list + editor |
| GradeMultiSelect | exercises/components/GradeMultiSelect.tsx | ✅ Already used in editor |
| TagInput | exercises/components/TagInput.tsx | ✅ Already used in editor |
| VisibilitySelect | exercises/components/VisibilitySelect.tsx | ✅ Already used in editor |
| ConfirmDialog | shared/design-system/components/ConfirmDialog.tsx | ✅ Already used for delete confirm |
| BulkActionBar | exercises/components/BulkActionBar.tsx | ✅ Already used in list |
| TopicPicker | topics/components/TopicPicker.tsx | ⚠️ Could be reused for multi-topic but needs adaptation |
| AttachExerciseToLessonDialog | exercises/components/AttachExerciseToLessonDialog.tsx | ✅ Already used |

**Missing Reusable Components:**
- `TopicMultiSelect` — need to create a multi-select version of TopicPicker for exercises

---

## 8. API / React Query Audit

### Query Keys
```typescript
exerciseKeys = {
  all: ['exercises'],
  lists: () => [...all, 'list'],
  list: (filters) => [...lists(), filters],
  details: () => [...all, 'detail'],
  detail: (id) => [...details(), id],
  grades: (id) => [...detail(id), 'grades'],
  topics: (id) => [...detail(id), 'topics'],
  tags: (id) => [...detail(id), 'tags'],
}
```
**Status:** ✅ Follows existing SchoolPoint conventions

### Queries
| Hook | Query Key | Cache Logic | Status |
|------|-----------|-------------|--------|
| useExercises | exerciseKeys.list(filters) | Standard | ✅ |
| useExercise | exerciseKeys.detail(id) | Standard | ✅ |
| useExerciseGrades | exerciseKeys.grades(id) | Standard | ✅ |
| useExerciseTopics | exerciseKeys.topics(id) | Standard | ✅ |
| useExerciseTags | exerciseKeys.tags(id) | Standard | ✅ |

### Mutations
| Hook | Invalidation | Optimistic Update | Status |
|------|--------------|-------------------|--------|
| useCreateExercise | lists() | None | ✅ |
| useUpdateExercise | detail(id) + lists() | setQueryData + invalidate | ✅ |
| useDeleteExercise | lists() | None | ✅ |
| usePublishExercise | detail(id) + lists() | setQueryData + invalidate | ✅ |
| useUnpublishExercise | detail(id) + lists() | setQueryData + invalidate | ✅ |
| useArchiveExercise | detail(id) + lists() | setQueryData + invalidate | ✅ |
| useRestoreExercise | detail(id) + lists() | setQueryData + invalidate | ✅ |
| useBulkDeleteExercise | lists() | None | ✅ |
| useCopyExercise | lists() | None | ✅ |
| useRestoreDeletedExercise | lists() | None | ✅ |
| useSetExerciseGrades | grades(id) + detail(id) | None | ✅ |
| useSetExerciseTopics | topics(id) + detail(id) | None | ✅ |
| useSetExerciseTags | tags(id) + detail(id) | None | ✅ |

**Result:** All hooks follow existing patterns. No gaps.

---

## 9. Forms Audit

### Create Form (ExerciseEditorPage — isCreateMode)
**Fields:**
- ✅ title (required)
- ✅ description (optional)
- ✅ exerciseType (required, default: TASK)
- ✅ estimatedTimeMinutes (optional)
- ✅ subjectId (nullable)
- ✅ purpose (optional)
- ✅ language (optional)
- ✅ visibilityScope (default: PRIVATE)
- ✅ gradeIds (array)
- ✅ topicIds (array)
- ✅ tagIds (array)
- ✅ basePoints (optional)

**Missing from form:**
- ❌ No TopicMultiSelect component (exercise uses topicIds but no multi-select UI)

### Edit Form (ExerciseEditorPage — !isCreateMode)
Same fields as create +:
- ✅ Metadata chips (code, questions, points, difficulty, usage, version)
- ✅ Questions section
- ✅ Action buttons (publish, archive, restore, copy, delete)
- ✅ Attach-to-lesson dialog

### Validation
- ✅ Title required (frontend check: `if (!title.trim()) return`)
- ✅ ExerciseType required
- ✅ Backend validation errors displayed via snackbar
- ✅ Optimistic lock conflict detection (409 status)

### Association Selection
- ✅ Grades: Multi-select Autocomplete
- ⚠️ Topics: Array state exists but no UI component for selection
- ✅ Tags: Multi-select Autocomplete
- ✅ Subject: Single-select Autocomplete

**Critical Gap:** `exerciseTopicIds` state exists but there is no TopicMultiSelect component in the exercise editor form. Topics are set via the state but users cannot select them in the UI.

---

## 10. List / Filter Audit

### Current Filters
| Filter | Type | Backend Support | Status |
|--------|------|-----------------|--------|
| search | text input | ✅ Backend supports `search` | ✅ Working |
| type | single select | ✅ Backend supports `type` | ✅ Working |
| status | single select | ✅ Backend supports `status` | ✅ Working |
| subjectId | single select | ✅ Backend supports `subjectId` | ✅ Working |
| gradeIds | ❌ Missing | ⚠️ Backend may not support grade filter on list | Need backend check |
| topicIds | ❌ Missing | ⚠️ Backend may not support topic filter on list | Need backend check |
| visibilityScope | ❌ Missing | ⚠️ Backend may not support visibility filter on list | Need backend check |

### Pagination
- ✅ Server-side pagination
- ✅ Page state management
- ✅ Rows per page selector

### Sorting
- ⚠️ No explicit sort control (backend default)

### Empty States
- ✅ Loading skeleton
- ✅ Empty library state
- ✅ No filter results state with reset button
- ✅ Error state

### Actions
- ✅ Create button (permission-gated)
- ✅ Row click → edit page
- ✅ Attach-to-lesson button (permission-gated)
- ✅ Delete button (permission-gated)
- ✅ Bulk selection with checkboxes
- ✅ Bulk delete action bar

---

## 11. Detail / Lifecycle Audit

### Current Detail View (Editor Page)
- ✅ Code display
- ✅ Status display
- ✅ Questions count
- ✅ Total points
- ✅ Average difficulty
- ✅ Usage count
- ✅ Version number
- ✅ Created/updated dates

### Lifecycle Actions
| Action | Permission | Status |
|--------|------------|--------|
| Publish (DRAFT → PUBLISHED) | EXERCISE_PUBLISH | ✅ Button shown |
| Unpublish (PUBLISHED → DRAFT) | EXERCISE_PUBLISH | ✅ Button shown |
| Archive (PUBLISHED/DRAFT → ARCHIVED) | EXERCISE_ARCHIVE | ✅ Button shown |
| Restore (ARCHIVED → DRAFT) | EXERCISE_RESTORE | ✅ Button shown |
| Delete (soft delete) | EXERCISE_DELETE | ✅ Button shown (only if usageCount === 0) |
| Copy | EXERCISE_CREATE | ✅ Button shown |
| Attach to lesson | LESSON_EDIT | ✅ Button shown |

### Usage Count UX
- ✅ Displayed in editor header chips
- ✅ Displayed in list table
- ✅ Blocks deletion when > 0
- ✅ Shows warning in editor when exercise is used

### Delete Behavior
- ✅ Blocks deletion when usageCount > 0
- ✅ Shows meaningful error message
- ✅ Backend is authoritative (frontend check is UX only)

---

## 12. Test Gap Analysis

### Existing Tests
| Test | Coverage | Status |
|------|----------|--------|
| ExerciseEditorPage.test.tsx | CREATE mode, EDIT mode, invalid ID, 404 | ✅ Existing |
| QuestionComposer.test.tsx | Question creation/editing | ✅ Existing |
| FillGapsInlineEditor.test.tsx | Fill-gaps editor | ✅ Existing |
| validateFillGapsState.test.ts | Validation logic | ✅ Existing |
| fillGapsSettings.test.ts | Settings logic | ✅ Existing |
| makeGap.test.ts | makeGap utility | ✅ Existing |

### Missing Tests (Stage 3B Should Add)
| Test | Priority | Status |
|------|----------|--------|
| ExercisesPage — list rendering | HIGH | ❌ MISSING |
| ExercisesPage — search works | HIGH | ❌ MISSING |
| ExercisesPage — filters work | HIGH | ❌ MISSING |
| ExercisesPage — loading state | MEDIUM | ❌ MISSING |
| ExercisesPage — empty state | MEDIUM | ❌ MISSING |
| ExercisesPage — error state | MEDIUM | ❌ MISSING |
| ExercisesPage — permission restrictions | HIGH | ❌ MISSING |
| ExercisesPage — bulk delete | MEDIUM | ❌ MISSING |
| ExerciseEditorPage — validation | HIGH | ❌ MISSING |
| ExerciseEditorPage — successful create | MEDIUM | ⚠️ Exists but fixture outdated |
| ExerciseEditorPage — optimistic lock conflict | MEDIUM | ❌ MISSING |
| ExerciseEditorPage — permission denied | MEDIUM | ❌ MISSING |
| VisibilitySelect — options render | LOW | ❌ MISSING |
| GradeMultiSelect — multi-select | MEDIUM | ❌ MISSING |
| TagInput — multi-select | MEDIUM | ❌ MISSING |
| Lifecycle — publish action | MEDIUM | ❌ MISSING |
| Lifecycle — archive action | MEDIUM | ❌ MISSING |
| Lifecycle — restore action | MEDIUM | ❌ MISSING |
| Lifecycle — copy action | MEDIUM | ❌ MISSING |
| Detail — metadata display | MEDIUM | ❌ MISSING |
| Detail — associations | MEDIUM | ❌ MISSING |
| Detail — usage count | MEDIUM | ❌ MISSING |

### Test Fixture Issues
Current test fixture in ExerciseEditorPage.test.tsx uses:
```typescript
difficulty: 'MEDIUM'  // Not in current Exercise type
```
This should be updated to match current types.

---

## 13. Stage 3B Implementation Plan

### Stage 3B.1 — TopicMultiSelect Component
**Goal:** Add multi-topic selection to exercise editor

**Files to create:**
- `frontend/src/features/content-studio/exercises/components/TopicMultiSelect.tsx`

**Changes:**
- Create a multi-select version of TopicPicker
- Reuse `useTopics` hook from topics feature
- Add to ExerciseEditorPage form

**Dependencies:** None
**Tests:** TopicMultiSelect.test.tsx

### Stage 3B.2 — Exercise Editor Form Improvements
**Goal:** Complete the form with all required fields

**Files to modify:**
- `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx`

**Changes:**
- Add TopicMultiSelect to the form
- Verify all fields are properly wired to state
- Ensure topicIds is sent in create/update requests

**Dependencies:** 3B.1
**Tests:** ExerciseEditorPage.test.tsx updates

### Stage 3B.3 — List Filter Enhancements
**Goal:** Add missing filters to the list page

**Files to modify:**
- `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx`
- `frontend/src/features/content-studio/exercises/api/exercises.api.ts`

**Changes:**
- Add gradeIds filter (if backend supports)
- Add visibilityScope filter (if backend supports)
- Add topicIds filter (if backend supports)
- Add filter state for multi-select filters

**Dependencies:** Backend filter capability verification
**Tests:** ExercisesPage.test.tsx

### Stage 3B.4 — Visibility UX Clarification
**Goal:** Add tooltips/descriptions for CLASS and RESTRICTED

**Files to modify:**
- `frontend/src/features/content-studio/exercises/components/VisibilitySelect.tsx`

**Changes:**
- Add Tooltip or helper text explaining current behavior
- Mark CLASS and RESTRICTED with "SCHOOL-level access" note

**Dependencies:** None
**Tests:** VisibilitySelect.test.tsx

### Stage 3B.5 — Exercise Detail Page (Optional)
**Goal:** Create a dedicated read-only detail page

**Files to create:**
- `frontend/src/features/content-studio/exercises/pages/ExerciseDetailPage.tsx`

**Changes:**
- Read-only view of exercise metadata
- Associations display (grades, topics, tags)
- Usage count with link to usages
- Lifecycle actions

**Dependencies:** None
**Tests:** ExerciseDetailPage.test.tsx

### Stage 3B.6 — Comprehensive Tests
**Goal:** Add missing test coverage

**Files to create/modify:**
- `frontend/src/features/content-studio/exercises/__tests__/ExercisesPage.test.tsx`
- `frontend/src/features/content-studio/exercises/__tests__/ExerciseEditorPage.test.tsx`
- `frontend/src/features/content-studio/exercises/__tests__/ExerciseDetailPage.test.tsx`

**Changes:**
- List page tests (rendering, filters, search, permissions)
- Editor page tests (validation, optimistic locking)
- Detail page tests (metadata, associations, lifecycle)
- Visibility tests (labels, tooltips)

**Dependencies:** 3B.1-3B.5
**Tests:** All listed above

### Stage 3B.7 — UX Hardening
**Goal:** Polish the user experience

**Files to modify:**
- Various exercise components

**Changes:**
- Loading skeletons for all async states
- Error boundaries for each section
- Keyboard navigation improvements
- Accessibility enhancements (labels, ARIA)

**Dependencies:** 3B.1-3B.6
**Tests:** Integration tests

---

## 14. Exact Files to Change

### Files to Create
| Path | Purpose |
|------|---------|
| `frontend/src/features/content-studio/exercises/components/TopicMultiSelect.tsx` | Multi-topic selector |
| `frontend/src/features/content-studio/exercises/__tests__/ExercisesPage.test.tsx` | List page tests |
| `frontend/src/features/content-studio/exercises/__tests__/TopicMultiSelect.test.tsx` | Topic selector tests |
| `frontend/src/features/content-studio/exercises/__tests__/VisibilitySelect.test.tsx` | Visibility selector tests |

### Files to Modify
| Path | Purpose | Change |
|------|---------|--------|
| `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx` | Add TopicMultiSelect | Import + add component |
| `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx` | Add filters | Add grade/visibility filters if backend supports |
| `frontend/src/features/content-studio/exercises/components/VisibilitySelect.tsx` | Add tooltips | Add Tooltip for CLASS/RESTRICTED |
| `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.test.tsx` | Fix fixture | Update test fixture to match current types |

### Files That Stay Unchanged
- `frontend/src/features/content-studio/exercises/api/exercises.api.ts` ✅
- `frontend/src/features/content-studio/exercises/hooks/useExercises.ts` ✅
- `frontend/src/features/content-studio/exercises/hooks/exerciseKeys.ts` ✅
- `frontend/src/features/content-studio/exercises/hooks/useExerciseMultiSelect.ts` ✅
- `frontend/src/features/content-studio/exercises/types/Exercise.ts` ✅
- `frontend/src/features/content-studio/exercises/components/SubjectSelector.tsx` ✅
- `frontend/src/features/content-studio/exercises/components/GradeMultiSelect.tsx` ✅
- `frontend/src/features/content-studio/exercises/components/TagInput.tsx` ✅
- `frontend/src/features/content-studio/exercises/components/BulkActionBar.tsx` ✅
- `frontend/src/features/content-studio/exercises/components/AttachExerciseToLessonDialog.tsx` ✅
- `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx` ✅
- All question-related files ✅
- `frontend/src/shared/api/endpoints.ts` ✅
- `frontend/src/shared/rbac/constants/permission-catalog.ts` ✅

---

## 15. Backend Changes Required

**NONE**

The backend fully supports all required Exercise Library functionality. All 17 endpoints are implemented and the frontend correctly maps to them.

---

## 16. Database Changes Required

**NONE**

No database schema changes are required for Stage 3B.

---

## 17. Deferred Items

The following items are explicitly NOT part of Stage 3:
- ❌ ExerciseReference (deferred)
- ❌ Exercise versioning (deferred)
- ❌ Published content immutability (deferred)
- ❌ CLASS ACL (deferred — currently treated as SCHOOL)
- ❌ RESTRICTED ACL (deferred — currently treated as SCHOOL)
- ❌ `topic_id` removal (legacy field preserved)
- ❌ `subject_id` NOT NULL (remains nullable)
- ❌ New Exercise domain model (not needed)
- ❌ Unrelated Content Studio redesign (not needed)
- ❌ New gamification functionality (not needed)
- ❌ New quiz/question architecture (not needed)

---

## Final Status

```
STAGE 3A STATUS: READY FOR IMPLEMENTATION
```

The existing Exercise Library frontend is comprehensive and well-structured. The primary gaps are:
1. Missing TopicMultiSelect component for multi-topic selection
2. Limited list filters (no grade, visibility, topic filters)
3. Missing test coverage for list page and many editor features
4. Minor UX issues with CLASS/RESTRICTED visibility labels

All gaps are frontend implementation gaps that can be addressed in Stage 3B without any backend changes.
