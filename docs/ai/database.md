# Database Schema

## Current Implementation

- **Database:** PostgreSQL, **Migrations:** Flyway 10.15.0
- **Total migrations:** 184 files, **Latest:** V190
- **Extensions:** uuid-ossp, pgcrypto

### Key Tables

**Security:** roles (6), permissions (160+), role_permissions, user_permission_assignments, permission_grants, permission_delegation_rules

**Users:** users, student_profiles, teacher_profiles, parent_profiles, parent_students, user_preferences, password_history

**Education:** education_program, program_grade, program_grade_subject, topic, lesson, lesson_document (JSONB), activity, exercise, lesson_readiness_requirement (1:1 per lesson, MIN_EXERCISES threshold), lesson_author_readiness (1:1 per lesson, explicit human confirmation: confirmed/confirmed_by/confirmed_at, independent of system readiness and lesson.status)

**Assessment:** question, question_version, question_option, quiz, quiz_version, quiz_question, quiz_attempt, question_attempt

**Homework:** homework (1:1 per lesson), homework_item (EXERCISE or TEST)

**Media:** media_asset (IMAGE/FILE/VIDEO, SHA-256 — now lesson_id nullable for exercise-PDF reuse)

**PDF Exercises:** pdf_exercise_documents (UUID PK, FK→exercise, FK→media_asset, pageCount), pdf_exercise_fields (UUID PK, FK→pdf_exercise_documents, page/sort order, DOUBLE PRECISION rect, fieldType, name, required, readOnly)

**Audit:** audit_events (immutable, SHA-256 hash chain), audit_hash_chain_state (singleton)

**Navigation:** navigation_module, navigation_items, navigation_version, screens, screen_permissions

### Important Constraints

Partial unique indexes for soft-delete on: program_grade, program_grade_subject, topic, lesson, activity, homework, education_program

One active homework per lesson (unique partial on lesson_id)

One active draft per program (unique partial on copied_from_program_id)

### Dropped Subsystems

1. Curriculum table (V131) — direct FK replaced it
2. GradeSubject table (V131) — program_grade_subject replaced it
3. Grading subsystem (V132) — course, grades, grade_rules all dropped
4. Tenant architecture (V90) — completely removed
5. Chapter table (V119) — removed

### Recent Changes (V121-V178)

V121: NOT NULL constraints finalized. V130: Direct FK topic→PGS. V131: Dropped curriculum+grade_subject. V132: Dropped grading. V133: Renamed program→education_program. V135: Copy-on-write. V139: lesson_document table. V140: lesson.status. V141: media_asset. V143: homework tables. V149: exercise table. V150: permission category fix. V155: Dropped exercise content column. V174: exercise_references. V177: exercise junction IDs. **V178: PDF exercise tables (pdf_exercise_documents + pdf_exercise_fields); media_asset.lesson_id made nullable.** V190: lesson_readiness_requirement (lesson_id 1:1 FK ON DELETE CASCADE, min_exercises 0..1000 CHECK, partial unique active index; no backfill — missing row reads as 0). V191: lesson_author_readiness (lesson_id 1:1 FK ON DELETE CASCADE, confirmed/confirmed_by/confirmed_at, partial unique active index; no backfill — missing row reads as authorReady=false; unconfirm clears confirmed_by/confirmed_at; archived lessons rejected via Lesson.ensureEditable; lesson.status untouched).
