# Database Schema

## Current Implementation

- **Database:** PostgreSQL, **Migrations:** Flyway 10.15.0
- **Total migrations:** 189 files, **Latest:** V195
- **Extensions:** uuid-ossp, pgcrypto

### Key Tables

**Security:** roles (6), permissions (160+), role_permissions, user_permission_assignments, permission_grants, permission_delegation_rules

**Users:** users, student_profiles, teacher_profiles, parent_profiles, parent_students, user_preferences, password_history

**Education:** education_program, program_grade, program_grade_subject, topic, lesson, lesson_document (JSONB), activity, exercise, lesson_readiness_requirement (1:1 per lesson, MIN_EXERCISES threshold), lesson_author_readiness (1:1 per lesson, explicit human confirmation: confirmed/confirmed_by/confirmed_at, independent of system readiness and lesson.status)

**Assessment:** question, question_version, question_option, quiz, quiz_version, quiz_question, quiz_attempt, question_attempt

**Homework:** homework (1:1 per lesson), homework_item (EXERCISE or TEST)

**Media:** media_asset (IMAGE/FILE/VIDEO, SHA-256 — now lesson_id nullable for exercise-PDF reuse; orphaned_at GC grace marker, Phase 5.4)

**Lesson editor state:** lesson_editor_state (V194+V195, at most one active row per (user, lesson): expanded_pdf_block_id UUID-string NULL (V194, untouched by V195); V195 adds expanded_block_kind ('PDF'|'EPUB', NULL = legacy row reads via pdf column), expanded_epub_block_id UUID-string NULL, epub_location VARCHAR(2048) NULL (personal EPUB progress, opaque frontend string); FK→lesson ON DELETE CASCADE; partial unique active index; no backfill — missing row reads as collapsed)

**PDF Exercises:** pdf_exercise_documents (UUID PK, FK→exercise, FK→media_asset, pageCount), pdf_exercise_fields (UUID PK, FK→pdf_exercise_documents, page/sort order, DOUBLE PRECISION rect, fieldType, name, required, readOnly)

**Exercise Audio:** exercise_audio_documents (UUID PK, FK→exercise, FK→media_asset, title, sort_order; soft-delete via is_deleted/deleted_at; NO question linkage — audio belongs to the Exercise as a whole)

**Audit:** audit_events (immutable, SHA-256 hash chain), audit_hash_chain_state (singleton)

**Navigation:** navigation_module, navigation_items, navigation_version, screens, screen_permissions

### Important Constraints

Partial unique indexes for soft-delete on: program_grade, program_grade_subject, topic, lesson, activity, homework, education_program

### Readiness counting semantics (QUESTION_REFERENCE in the active draft document)

- `actual` (MIN_EXERCISES) is computed, never stored: count of top-level `QUESTION_REFERENCE` blocks in `lesson_document.content` of the lesson's active DRAFT (`QuestionReferenceCounter` over `LessonDocumentRepository.findActiveDraftsByLessonIds` / `findByLessonIdAndStatusAndIsDeletedFalse`). API field names (`minExercises`, `progress.exercises.{required, actual, satisfied}`) are unchanged (ADR-017).
- One `QUESTION_REFERENCE` block = 1 unit. The same question placed twice gives `actual = 2` (no DISTINCT).
- Broken references still count: presence of the block in the draft content is enough; the source question/activity is never existence-checked.
- Only top-level `content.blocks[]` entries with `type = "QUESTION_REFERENCE"` count — nested mentions in arbitrary block data are ignored.
- No active DRAFT → `actual = 0` (never falls back to Activity rows or the published document).
- `required` = `lesson_readiness_requirement.min_exercises` (missing row reads as 0); `authorReady` is independent (`lesson_author_readiness`), publication status untouched.
- Batch readiness (`LessonReadinessSummaryService`) loads draft documents for the whole `lessonIds` set in one query (plus requirements + author confirmations = ≤3 SQL queries total).

One active homework per lesson (unique partial on lesson_id)

One active draft per program (unique partial on copied_from_program_id)

### Dropped Subsystems

1. Curriculum table (V131) — direct FK replaced it
2. GradeSubject table (V131) — program_grade_subject replaced it
3. Grading subsystem (V132) — course, grades, grade_rules all dropped
4. Tenant architecture (V90) — completely removed
5. Chapter table (V119) — removed

### Recent Changes (V121-V178)

V121: NOT NULL constraints finalized. V130: Direct FK topic→PGS. V131: Dropped curriculum+grade_subject. V132: Dropped grading. V133: Renamed program→education_program. V135: Copy-on-write. V139: lesson_document table. V140: lesson.status. V141: media_asset. V143: homework tables. V149: exercise table. V150: permission category fix. V155: Dropped exercise content column. V174: exercise_references. V177: exercise junction IDs. **V178: PDF exercise tables (pdf_exercise_documents + pdf_exercise_fields); media_asset.lesson_id made nullable.** V190: lesson_readiness_requirement (lesson_id 1:1 FK ON DELETE CASCADE, min_exercises 0..1000 CHECK, partial unique active index; no backfill — missing row reads as 0). V191: lesson_author_readiness (lesson_id 1:1 FK ON DELETE CASCADE, confirmed/confirmed_by/confirmed_at, partial unique active index; no backfill — missing row reads as authorReady=false; unconfirm clears confirmed_by/confirmed_at; archived lessons rejected via Lesson.ensureEditable; lesson.status untouched). V192: media_asset.orphaned_at (GC grace-period marker, NULL = not in grace; row stays active while marked; no backfill). V193: exercise_audio_documents (Exercise 1:N audio sidecar: UUID PK, FK→exercise, FK→media_asset, title NOT NULL, sort_order ≥ 0 CHECK, version/is_deleted/deleted_at; partial index (exercise_id, sort_order) WHERE is_deleted = FALSE; ordering key sort_order ASC, created_at ASC). V194: lesson_editor_state ((user_id, lesson_id) active-unique, FK lesson ON DELETE CASCADE, expanded_pdf_block_id UUID-string NULL + shape CHECK, partial unique active index; no backfill — missing row reads as collapsed; per-user panel state, never in lesson_document). V195: lesson_editor_state unified document panel (ADD COLUMN expanded_block_kind VARCHAR(16) NULL + CHECK IN ('PDF','EPUB'), expanded_epub_block_id VARCHAR(36) NULL + UUID-shape CHECK, epub_location VARCHAR(2048) NULL; pdf column untouched — legacy rows keep restoring; no backfill — new columns NULL mean "no EPUB open / no progress"; forward-only, manual DOWN documented in-file).
