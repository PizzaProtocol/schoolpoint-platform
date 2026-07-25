# ADR-001: Soft-Delete Unique Constraint Strategy

## Status

DRAFT — awaiting business confirmation for classification decisions

## Context

SchoolPoint uses soft-delete (`isDeleted = true` or `deletedAt IS NOT NULL`) across most entities. When a record is soft-deleted, its unique constraint values (e.g. `code`, `username`, `email`) remain in the table, preventing creation of a new record with the same values.

This causes a production bug: after deleting a `GradeSubject` with code "MATH-9", a teacher cannot create a new `GradeSubject` with the same code — the database throws `DataIntegrityViolationException` because the application-layer check (`existsBy...AndIsDeletedFalse`) passes, but the DB constraint sees the deleted record.

The fix is not uniform: each constraint must be classified by whether its values should be reusable after deletion.

## Classification Categories

| Category | Meaning | Action |
|----------|---------|--------|
| **Business Reusable** | User should be able to create a new record with the same value after soft-delete | Replace with partial unique index `WHERE is_deleted = false` |
| **Technical Immutable** | Value is a technical/system identifier; reuse could break permissions, routing, or feature detection | No change — keep standard unique index |
| **System Identifier** | Value is a personal or security-sensitive identifier (username, email); reuse creates security/privacy risks | No change — keep standard unique index |
| **Natural Key** | Value is a stable business key that must remain unique across all states (including deleted) | No change — keep standard unique index |

## Classification Table

### Education Module

| Table | Constraint | Columns | Classification | Rationale |
|-------|-----------|---------|---------------|-----------|
| `grade_subject` | `uk_grade_subject_program_code` | (program_id, code) | **Business Reusable** | Teacher deletes a GradeSubject, then wants to create a new one with the same code in the same program. — **CONFIRMATION NEEDED** |
| `grade_subject` | `uk_grade_subject_subject_grade` | (subject_id, grade_id) | **Business Reusable** | After removing a subject from a program, the same subject+grade combination could be re-added. — **CONFIRMATION NEEDED** |
| `topic` | `uk_topic_grade_subject_code` | (grade_subject_id, code) | **Business Reusable** | Topic codes are scoped to GradeSubject; reuse after delete is expected. — **CONFIRMATION NEEDED** |
| `lesson` | `uk_lesson_topic_code` | (topic_id, code) | **Business Reusable** | Same pattern as Topic. — **CONFIRMATION NEEDED** |
| `activity` | `uk_activity_lesson_code` | (lesson_id, code) | **Business Reusable** | Same pattern as Lesson. — **CONFIRMATION NEEDED** |
| `curriculum` | `uk_curriculum_grade_subject_grade_level` | (grade_subject_id, grade_level) | **Business Reusable** | One curriculum per grade level; after deletion, a new one should be creatable. — **CONFIRMATION NEEDED** |

### Dictionary Module

| Table | Constraint | Columns | Classification | Rationale |
|-------|-----------|---------|---------------|-----------|
| `subject_type` | `uk_subject_type_code` | (code) | **Business Reusable** | Reference data managed by admins; low churn but should be reusable. — **CONFIRMATION NEEDED** |
| `subject_type` | `uk_subject_type_sort_order` | (sort_order) | **Business Reusable** | Sort order reuse after deletion is acceptable. — **CONFIRMATION NEEDED** |
| `learning_area` | `uk_learning_area_code` | (code) | **Business Reusable** | Same as subject_type — reference data. — **CONFIRMATION NEEDED** |
| `education_system` | unique(code) | (code) | **Business Reusable** | Education system codes (e.g. "FGOS"); reuse after deletion is acceptable. — **CONFIRMATION NEEDED** |

### Navigation & Feature Module

| Table | Constraint | Columns | Classification | Rationale |
|-------|-----------|---------|---------------|-----------|
| `navigation_items` | unique(code) | (code) | **Technical Immutable** | Codes used in permission resolution and screen routing. Reuse could cause stale permission references. |
| `navigation_module` | unique(code) | (code) | **Technical Immutable** | Same as navigation_items. |
| `platform_feature` | unique(code) | (code) | **Technical Immutable** | Feature codes used in feature detection logic. Reuse could cause inconsistent behaviour. |

### CMF Module

| Table | Constraint | Columns | Classification | Rationale |
|-------|-----------|---------|---------------|-----------|
| `draft` | `uk_draft_content_type_content_id` | (content_type, content_id) | **Business Reusable** | Only one draft per content; after soft-delete, a new draft should be creatable. — **CONFIRMATION NEEDED** |
| `content_snapshot` | `uk_content_snapshot_content_type_content_id_version` | (content_type, content_id, version_number) | **Not applicable** | Entity has no soft-delete — it is immutable. |
| `workflow_definition` | `uk_workflow_definition_name_content_type` | (name, content_type) | **Business Reusable** | Low churn, but should be reusable. — **CONFIRMATION NEEDED** |

### User Module

| Table | Constraint | Columns | Classification | Rationale |
|-------|-----------|---------|---------------|-----------|
| `users` | unique(username) | (username) | **System Identifier** | Reusing a deleted username is a security risk: impersonation, audit trail ambiguity, email/notification misdelivery. |
| `users` | unique(email) | (email) | **System Identifier** | Same as username. Email reuse after deletion could cause password reset attacks or notification leaks. |

## Actions

### No change — Technical Immutable
- `navigation_items.code`
- `navigation_module.code`
- `platform_feature.code`

### No change — System Identifier
- `users.username`
- `users.email`

### Require partial unique index `WHERE is_deleted = false`

For each Business Reusable constraint, create a partial unique index and drop the old constraint:

| Table | Index name | Columns | WHERE clause |
|-------|-----------|---------|-------------|
| `grade_subject` | `uq_grade_subject_program_code_active` | (program_id, code) | `is_deleted = false` |
| `grade_subject` | `uq_grade_subject_subject_grade_active` | (subject_id, grade_id) | `is_deleted = false` |
| `topic` | `uq_topic_grade_subject_code_active` | (grade_subject_id, code) | `is_deleted = false` |
| `lesson` | `uq_lesson_topic_code_active` | (topic_id, code) | `is_deleted = false` |
| `activity` | `uq_activity_lesson_code_active` | (lesson_id, code) | `is_deleted = false` |
| `curriculum` | `uq_curriculum_grade_subject_grade_level_active` | (grade_subject_id, grade_level) | `is_deleted = false` |
| `subject_type` | `uq_subject_type_code_active` | (code) | `is_deleted = false` |
| `subject_type` | `uq_subject_type_sort_order_active` | (sort_order) | `is_deleted = false` |
| `learning_area` | `uq_learning_area_code_active` | (code) | `is_deleted = false` |
| `education_system` | `uq_education_system_code_active` | (code) | `is_deleted = false` |
| `draft` | `uq_draft_content_type_content_id_active` | (content_type, content_id) | `is_deleted = false` |
| `workflow_definition` | `uq_workflow_definition_name_content_type_active` | (name, content_type) | `is_deleted = false` |

**Note on `NavigationItemEntity`, `NavigationModuleEntity`, `PlatformFeatureEntity`:** These use `deleted` (boolean) instead of `isDeleted` (Boolean). If reclassification is needed in the future, the WHERE clause must be `is_deleted = false` (column name).

**Note on `UserEntity`:** Uses `deletedAt` without `isDeleted`. Soft-delete is determined by `deletedAt IS NOT NULL`. Not affected (System Identifier).

## Migration Order

1. Create all partial unique indexes
2. Verify on staging: insert after soft-delete works, duplicate insert without soft-delete still blocked
3. Drop old unique constraints
4. Verify again

## Risk

- **Incorrect classification** is the primary risk. If a constraint marked `Business Reusable` should actually be `System Identifier`, the migration will silently allow values that should remain blocked
- **Mitigation:** All `CONFIRMATION NEEDED` entries require explicit business sign-off before migration
- **Rollback:** Re-create old constraints, drop partial indexes. Data integrity is preserved because partial indexes are a superset of constraints (they allow more, not less)

## Notes

- ContentSnapshot excluded — no soft-delete (immutable)
- SchoolEntity, ModerationTask, QuestionEntity, QuizEntity — no unique constraints, not affected
- This ADR does not decide when to remove soft-deleted records (data retention policy) — that is a separate concern
