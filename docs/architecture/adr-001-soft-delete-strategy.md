# ADR-001: Soft-Delete Unique Constraint Strategy

## Status

APPROVED — with partial confirmation (6 of 12 business candidates confirmed, 5 require further analysis, 6 rejected)

## Context

SchoolPoint uses soft-delete (`isDeleted = true` or `deletedAt IS NOT NULL`) across most entities. When a record is soft-deleted, its unique constraint values (e.g. `code`, `username`, `email`) remain in the table, preventing creation of a new record with the same values.

This causes a production bug: after deleting a `GradeSubject` with code "MATH-9", a teacher cannot create a new `GradeSubject` with the same code — the database throws `DataIntegrityViolationException` because the application-layer check (`existsBy...AndIsDeletedFalse`) passes, but the DB constraint sees the deleted record.

The fix is not uniform: each constraint must be classified by whether its values should be reusable after deletion.

## Classification Categories

| Category | Meaning | Action |
|----------|---------|--------|
| **Business Reusable** | User should be able to create a new record with the same value after soft-delete | Replace with partial unique index `WHERE is_deleted = false` |
| **Technical Immutable** | Value is a technical/system identifier; reuse could break permissions, routing, or feature detection | Keep standard unique index |
| **System Identifier** | Value is a personal or security-sensitive identifier (username, email); reuse creates security/privacy risks | Keep standard unique index |
| **Natural Key** | Value is a stable business key that must remain unique across all states (including deleted) | Keep standard unique index |

## Classification Table

### Education Module

| Entity | Constraint | Columns | Category | Migration Decision | Reason |
|--------|-----------|---------|----------|-------------------|--------|
| GradeSubject | `uk_grade_subject_program_code` | (program_id, code) | Business Reusable | ✅ **Partial Unique** | Код принадлежит содержимому программы. После удаления логично разрешить создать новый |
| GradeSubject | `uk_grade_subject_subject_grade` | (subject_id, grade_id) | Business Reusable | ⚠️ **ANALYSIS NEEDED** | Бизнес-инвариант. Подтвердить, допускается ли новый GradeSubject после удаления старого |
| Topic | `uk_topic_grade_subject_code` | (grade_subject_id, code) | Business Reusable | ✅ **Partial Unique** | Код темы можно использовать повторно после удаления |
| Lesson | `uk_lesson_topic_code` | (topic_id, code) | Business Reusable | ✅ **Partial Unique** | Аналогично Topic |
| Activity | `uk_activity_lesson_code` | (lesson_id, code) | Business Reusable | ✅ **Partial Unique** | Аналогично Lesson |
| Curriculum | `uk_curriculum_grade_subject_grade_level` | (grade_subject_id, grade_level) | Business Reusable | ⚠️ **ANALYSIS NEEDED** | Бизнес-ограничение «одна программа на уровень». Если архивирование используется вместо удаления — повторное создание должно быть разрешено |

### Dictionary Module

| Entity | Constraint | Columns | Category | Migration Decision | Reason |
|--------|-----------|---------|----------|-------------------|--------|
| SubjectType | `uk_subject_type_code` | (code) | Business Reusable | ✅ **Partial Unique** | Справочник, поддерживаемый администратором. Повторное создание после удаления логично |
| SubjectType | `uk_subject_type_sort_order` | (sort_order) | — | ⚠️ **ANALYSIS NEEDED** | Техническое ограничение порядка отображения. Решить, нужно ли делать partial |
| LearningArea | `uk_learning_area_code` | (code) | Business Reusable | ✅ **Partial Unique** | Аналогично SubjectType.code |
| EducationSystem | unique(code) | (code) | Natural Key | ❌ **Keep UNIQUE** | Глобальный системный справочник (RUSSIA, IB, CAMBRIDGE). Повторное использование кода сомнительно |

### CMF Module

| Entity | Constraint | Columns | Category | Migration Decision | Reason |
|--------|-----------|---------|----------|-------------------|--------|
| Draft | `uk_draft_content_type_content_id` | (content_type, content_id) | Business Reusable | ⚠️ **ANALYSIS NEEDED** | Инфраструктурный инвариант. Нужно понять логику CMF: допускается ли второй draft после удаления первого |
| ContentSnapshot | `uk_content_snapshot_content_type_content_id_version` | (content_type, content_id, version_number) | — | ❌ **No soft-delete** | Сущность иммутабельна — не имеет soft-delete |
| WorkflowDefinition | `uk_workflow_definition_name_content_type` | (name, content_type) | — | ❌ **Keep UNIQUE** | Инфраструктурная конфигурация. Имя — стабильный идентификатор |

### Navigation & Feature Module

| Entity | Constraint | Columns | Category | Migration Decision | Reason |
|--------|-----------|---------|----------|-------------------|--------|
| NavigationItemEntity | unique(code) | (code) | Technical Immutable | ❌ **Keep UNIQUE** | Коды используются в permission resolution и screen routing |
| NavigationModuleEntity | unique(code) | (code) | Technical Immutable | ❌ **Keep UNIQUE** | Аналогично NavigationItem |
| PlatformFeatureEntity | unique(code) | (code) | Technical Immutable | ❌ **Keep UNIQUE** | Коды feature detection. Reuse может вызвать неконсистентное поведение |

### User Module

| Entity | Constraint | Columns | Category | Migration Decision | Reason |
|--------|-----------|---------|----------|-------------------|--------|
| UserEntity | unique(username) | (username) | System Identifier | ❌ **Keep UNIQUE** | Security: reuse username — риск impersonation и audit trail ambiguity |
| UserEntity | unique(email) | (email) | System Identifier | ❌ **Keep UNIQUE** | Security: reuse email — риск password reset attacks и notification leaks |

## Entities NOT affected (no unique constraints or no soft-delete)

| Entity | Reason |
|--------|--------|
| Program | Нет unique constraints |
| SchoolEntity | Нет unique constraints |
| ModerationTask | Нет unique constraints |
| QuestionEntity | Нет unique constraints |
| QuizEntity | Нет unique constraints |
| ContentSnapshot | Нет soft-delete (иммутабельна) |

## Migration Plan (confirmed candidates)

For each confirmed Business Reusable constraint, create a partial unique index and drop the old constraint:

### Phase 1 — Confirmed (ready to implement)

| Table | Index name | Columns | WHERE clause |
|-------|-----------|---------|-------------|
| `grade_subject` | `uq_grade_subject_program_code_active` | (program_id, code) | `is_deleted = false` |
| `topic` | `uq_topic_grade_subject_code_active` | (grade_subject_id, code) | `is_deleted = false` |
| `lesson` | `uq_lesson_topic_code_active` | (topic_id, code) | `is_deleted = false` |
| `activity` | `uq_activity_lesson_code_active` | (lesson_id, code) | `is_deleted = false` |
| `subject_type` | `uq_subject_type_code_active` | (code) | `is_deleted = false` |
| `learning_area` | `uq_learning_area_code_active` | (code) | `is_deleted = false` |

### Phase 2 — Pending analysis (not yet confirmed)

| Table | Constraint | Question |
|-------|-----------|----------|
| `grade_subject` | `uk_grade_subject_subject_grade` | Допускается ли новый GradeSubject после удаления старого (subject_id, grade_id)? |
| `curriculum` | `uk_curriculum_grade_subject_grade_level` | Допускается ли повторное создание curriculum на тот же grade_level после архивации? |
| `subject_type` | `uk_subject_type_sort_order` | Нужно ли делать partial для sort_order? |
| `draft` | `uk_draft_content_type_content_id` | Допускается ли второй draft после удаления первого (согласно CMF логике)? |

### Never change

| Table | Constraint | Reason |
|-------|-----------|--------|
| `education_system` | unique(code) | Natural Key / System Catalog |
| `navigation_items` | unique(code) | Technical Immutable |
| `navigation_module` | unique(code) | Technical Immutable |
| `platform_feature` | unique(code) | Technical Immutable |
| `users` | unique(username) | System Identifier (security) |
| `users` | unique(email) | System Identifier (security) |

## Migration Order

1. Create all partial unique indexes for Phase 1 (confirmed)
2. Verify on staging: insert after soft-delete works, duplicate insert without soft-delete still blocked
3. Drop old unique constraints for Phase 1
4. Verify again
5. Phase 2 — after business analysis is complete

## Risk

- **Incorrect classification** is the primary risk. Phase 1 is low-risk (6 well-understood cases). Phase 2 requires explicit business sign-off
- **Rollback:** Re-create old constraints, drop partial indexes. Data integrity is preserved because partial indexes allow more, not less

## Notes

- `NavigationItemEntity`, `NavigationModuleEntity`, `PlatformFeatureEntity` use `deleted` (boolean column `is_deleted`) instead of `isDeleted` (Boolean). If reclassification is needed, WHERE clause must use column name `is_deleted`
- `UserEntity` uses `deletedAt` without `isDeleted`. Soft-delete = `deletedAt IS NOT NULL`. Not affected
- This ADR does not address data retention policy (when to physically remove soft-deleted records)
