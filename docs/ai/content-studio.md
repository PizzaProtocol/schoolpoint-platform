# Content Studio

## Current Implementation

### Hierarchy

```
Education System → Program → ProgramGrade → ProgramGradeSubject → Topic → Lesson → Activity → Question
```

Reusable library: Exercise (referenced by Activity)

### Frontend Structure

`features/content-studio/` with subdirectories:
- `dashboard/` — KPIs, quick actions, drafts overview
- `topics/` — Topic CRUD and detail views
- `lessons/` — Lesson CRUD, detail, activities workspace, homework tab
- `activities/` — Activity management per lesson
- `exercises/` — Exercise bank (reusable library)
- `homework/` — Homework/quiz assignment (LessonHomeworkWorkspace)
- `questions/` — Question CRUD
- `lifecycle/` — Content lifecycle state machine (draft/published/archived)
- `layout/` — AcademicContextBar, ContextDrawer, NavigationGuardDialog
- `services/` — content-editor.service.ts (Copy-on-Write logic)

### Backend Services

- LessonCommandService — lesson CRUD
- HomeworkService (CQRS) — homework CRUD
- QuestionBankService — question CRUD
- QuizBuilderService — quiz construction
- ExerciseService — exercise library

### Content Lifecycle

States: DRAFT → PUBLISHED → ARCHIVED

Copy-on-Write (ADR-014): When editing a published program, a working draft is created via `copied_from_program_id`. Only one active draft per program is allowed.

### Content Visibility

Topics support: PRIVATE, CLASS, SCHOOL, PUBLIC, RESTRICTED

### Homework Integration

Homework is the 5th tab in LessonDetailPage:
1. Активности (Activities)
2. Домашнее задание (Homework) — active
3. Тесты (Tests) — disabled
4. Материалы (Materials) — disabled
5. История (History) — disabled

Homework is 1:1 per lesson (enforced by unique partial index).

### Exercise Library

Exercise types: QUIZ, TASK, FLASHCARDS, GAME, SIMULATION

Exercise status: DRAFT → PUBLISHED → ARCHIVED

Activities reference Exercises via exercise_id FK.

## Known Issues

- Content Studio is the largest feature module (15 subdirectories).
- Some content lifecycle operations may lack complete audit coverage.
