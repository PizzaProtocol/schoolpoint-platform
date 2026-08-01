# Iteration 1B — Soft Delete Migration Report

## Status: COMPLETE ✅

### Summary

| Item | Status |
|------|--------|
| V96 — Create partial unique indexes (9 indexes) | ✅ Applied |
| V96 — No `CONCURRENTLY` usage | ✅ Fixed |
| V97 — Drop old unique constraints (9 constraints) | ✅ Applied |
| Integration tests — 18 test methods across 9 partial indexes | ✅ All pass |
| `mvn clean verify` — SoftDelete tests | ✅ 18/18 pass |
| `mvn clean verify` — Full build | ⚠️ 39 pre-existing failures (unrelated) |

### Flyway Migrations

- **V96** (`V96__create_partial_unique_indexes.sql`): Creates 9 partial unique indexes with `WHERE is_deleted = false`, covering:
  - `uk_subject_type_code` on `subject_type(code)`
  - `uk_learning_area_code` on `learning_area(code)`
  - `uk_draft_content` on `draft(content_type, content_id)`
  - `uk_grade_subject_program_code` on `grade_subject(program_id, code)`
  - `uk_grade_subject_subject_grade` on `grade_subject(subject_id, grade_id)`
  - `uk_topic_grade_subject_code` on `topic(grade_subject_id, code)`
  - `uk_lesson_topic_code` on `lesson(topic_id, code)`
  - `uk_activity_lesson_code` on `activity(lesson_id, code)`
  - `uk_curriculum_grade_subject_level` on `curriculum(grade_subject_id, grade_level)`

- **V97** (`V97__drop_old_unique_constraints.sql`): Drops the original UNIQUE constraints for the same 9 columns.

### Integration Test Coverage

`SoftDeleteUniqueConstraintIntegrationTest` has 9 nested classes (one per index), each with 2 test methods:

| Test Class | `createDuplicate_shouldThrow` | `softDeleteThenRecreate_shouldSucceed` |
|------------|:---:|:---:|
| SubjectTypeTest | ✅ | ✅ |
| LearningAreaTest | ✅ | ✅ |
| DraftTest | ✅ | ✅ |
| GradeSubjectTest (program_code) | ✅ | ✅ |
| GradeSubjectTest (subject_grade) | ✅ | ✅ |
| TopicTest | ✅ | ✅ |
| LessonTest | ✅ | ✅ |
| ActivityTest | ✅ | ✅ |
| CurriculumTest | ✅ | ✅ |

### Pre-existing Failures (Unrelated to this iteration)

39+ failures in:
- `UserProvisioningServiceTest` — `Audit.record()` returns null (mock setup issue)
- `UserStatusServiceTest` — Same `Audit.record()` issue
- `AccountServiceTest` — Same `Audit.record()` issue
- `UserRepositoryTest` — ApplicationContext load failure (`@ActiveProfiles("test")`)

These failures existed before Iteration 1B and are caused by missing `Audit` mock configuration — the `AuditDsl.custom()` method is called on a null return from `Audit.record()`.

### Key Fixes Made

1. **V96**: Removed `CONCURRENTLY` from all `CREATE INDEX` statements (Flyway runs inside a transaction)
2. **AppContext boot**: Added `app.admin.password=test123` and `spring.mail.properties.mail.smtp.auth=false` to `@TestPropertySource`
3. **Exception type**: Changed all `createDuplicate` tests from `DataIntegrityViolationException` to `ConstraintViolationException` (direct `EntityManager` calls bypass Spring exception translation)
4. **Dynamic values**: All codes, sort_orders, grade_levels, and FK IDs use `System.nanoTime()` / `++seq` for uniqueness
5. **Helper fix**: All `insert*` helpers use `uniqueSort()` for `sort_order` parameter to avoid collisions on non-migrated `uk_*_sort` constraints
