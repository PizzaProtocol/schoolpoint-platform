# Application Modules Architecture

> **Status:** Active specification for SchoolPoint functional modules.
>
> Modules are purely navigational — they group related pages and features in the UI. They do NOT participate in authorization. The only source of truth for authorization is **Permission**.

---

## Bounded Contexts (ADR-009)

> См. [ADR-009: Разделение bounded context — Platform Administration и Content Studio](ADR-009-bounded-contexts.md).

**Platform Administration** отвечает за создание и сопровождение академической структуры.
**Content Studio** — исключительно за создание и сопровождение образовательного контента внутри уже существующей академической структуры.

Поток зависимостей направлен строго вниз, обратных и циклических зависимостей нет:

```
Platform Administration ──создаёт структуру──▶ Academic Context ──▶ Content Studio ──создаёт контент──▶ Assessment
```

### Известный технический долг: PROGRAM_* в REFERENCE_DATA

С 2026-08-03 (Этап 2.1) `PROGRAM_*`, `CURRICULUM_*`, `CURRICULUM_GRADE_SUBJECT_*`, `PROGRAM_CURRICULUM_*` отнесены к `REFERENCE_DATA` (см. ADR-009, раздел «Технический долг»).

Программа обучения — это агрегат с собственной жизнью (версии, структура, учебные планы, история, публикация, архивирование), а не справочник. После завершения рефакторинга выделяется отдельный `ApplicationModule.ACADEMIC_STRUCTURE` (или `PROGRAM_MANAGEMENT`), если количество сущностей продолжит расти.

---

## Architecture Overview

```
Backend
  Role → Permissions (role_permissions)
              ↓
        ApplicationModuleResolver
        (Map<PermissionCode, ApplicationModule>)
              ↓
        IdentityResponse
          ├── defaultWorkspace: String
          └── permissions: List<String>

Frontend
  defaultWorkspace   → Layout / Theme / URL prefix
  permissions        → ApplicationModuleResolver → modules
                     → NavigationRegistry → Sidebar
                     → PermissionGuard → Pages
```

---

## ApplicationModule Enum

| Module | Description |
|--------|-------------|
| `DASHBOARD` | Dashboard and overview pages |
| `CONTENT_STUDIO` | Topics, Lessons, Activities, Courses, Chapters, Topic Proposals |
| `ASSESSMENTS` | Quizzes, Questions, Exams |
| `ACADEMIC` | Student grades, grade approval/rejection |
| `USERS` | Users, Roles, Permissions, Profiles, Memberships, Invitations |
| `ORGANIZATIONS` | Organizations, Schools, School Classes |
| `REFERENCE_DATA` | Programs, Curriculums, Education Systems, Subjects, Grade Levels, Class Templates |
| `GAMIFICATION` | Achievements, Rewards, Titles, Gamification Rules |
| `AUDIT` | Audit log and export |
| `REPORTS` | Report generation |
| `SETTINGS` | System settings, System Admin, Access Recovery |

---

## Permission → Module Mapping

### DASHBOARD

```
DASHBOARD_VIEW, DASHBOARD_CREATE, DASHBOARD_EDIT, DASHBOARD_DELETE, DASHBOARD_SHARE
```

### CONTENT_STUDIO

```
TOPIC_VIEW, TOPIC_CREATE, TOPIC_EDIT, TOPIC_DELETE,
TOPIC_PUBLISH, TOPIC_UNPUBLISH, TOPIC_ARCHIVE, TOPIC_RESTORE,

CHAPTER_VIEW, CHAPTER_CREATE, CHAPTER_EDIT, CHAPTER_DELETE,
CHAPTER_PUBLISH, CHAPTER_ARCHIVE, CHAPTER_RESTORE,

LESSON_VIEW, LESSON_CREATE, LESSON_EDIT, LESSON_DELETE,
LESSON_PUBLISH, LESSON_ARCHIVE, LESSON_RESTORE,

ACTIVITY_VIEW, ACTIVITY_CREATE, ACTIVITY_EDIT, ACTIVITY_DELETE,
ACTIVITY_PUBLISH, ACTIVITY_ARCHIVE, ACTIVITY_RESTORE,

TOPIC_PROPOSAL_VIEW, TOPIC_PROPOSAL_CREATE, TOPIC_PROPOSAL_MODERATE,

COURSE_VIEW, COURSE_CREATE, COURSE_EDIT, COURSE_DELETE
```

### ASSESSMENTS

```
QUIZ_VIEW, QUIZ_CREATE, QUIZ_EDIT, QUIZ_DELETE, QUIZ_PUBLISH,
QUIZ_ARCHIVE, QUIZ_REVIEW, QUIZ_ASSIGN, QUIZ_ATTEMPT, QUIZ_RESTORE,

QUESTION_VIEW, QUESTION_CREATE, QUESTION_EDIT, QUESTION_DELETE,
QUESTION_PUBLISH, QUESTION_ARCHIVE, QUESTION_REVIEW,
QUESTION_ANSWER, QUESTION_RESTORE
```

### ACADEMIC

```
STUDENT_GRADE_VIEW, STUDENT_GRADE_CREATE, STUDENT_GRADE_EDIT,
STUDENT_GRADE_APPROVE, STUDENT_GRADE_REJECT
```

### USERS

```
USER_VIEW, USER_CREATE, USER_EDIT, USER_DELETE, USER_ACTIVATE,
USER_DEACTIVATE, USER_RESET_PASSWORD, USER_FORCE_LOGOUT, USER_EMAIL_VERIFY,

ROLE_VIEW, ROLE_CREATE, ROLE_EDIT, ROLE_DELETE, ROLE_ASSIGN,
ROLE_ASSIGN_PERMISSION,

PERMISSION_VIEW, PERMISSION_CREATE, PERMISSION_EDIT, PERMISSION_DELETE,
PERMISSION_GRANT, PERMISSION_REVOKE,

TEACHER_PROFILE_VIEW, TEACHER_PROFILE_EDIT,
STUDENT_PROFILE_VIEW, STUDENT_PROFILE_EDIT,
PARENT_PROFILE_VIEW, PARENT_PROFILE_EDIT,

MEMBERSHIP_VIEW, MEMBERSHIP_CREATE, MEMBERSHIP_EDIT, MEMBERSHIP_DELETE,

INVITATION_VIEW, INVITATION_CREATE, INVITATION_REVOKE,

ONBOARDING_VIEW, ONBOARDING_ANSWER,

DELEGATION_RULE_VIEW, DELEGATION_RULE_CREATE,
DELEGATION_RULE_EDIT, DELEGATION_RULE_DELETE,

APPROVAL_REQUEST_CREATE, APPROVAL_REQUEST_VIEW_OWN,
APPROVAL_REQUEST_VIEW_ALL, APPROVAL_REQUEST_REVIEW,
APPROVAL_REQUEST_APPROVE, APPROVAL_REQUEST_REJECT,
APPROVAL_REQUEST_CANCEL, APPROVAL_REQUEST_EXECUTE
```

### ORGANIZATIONS

```
ORGANIZATION_VIEW, ORGANIZATION_CREATE, ORGANIZATION_EDIT, ORGANIZATION_DELETE,
SCHOOL_VIEW, SCHOOL_MANAGE,
SCHOOL_CLASS_VIEW, SCHOOL_CLASS_MANAGE
```

### REFERENCE_DATA

```
PROGRAM_VIEW, PROGRAM_CREATE, PROGRAM_EDIT, PROGRAM_DELETE,
PROGRAM_ACTIVATE, PROGRAM_DEACTIVATE, PROGRAM_RESTORE,

CURRICULUM_VIEW, CURRICULUM_CREATE, CURRICULUM_EDIT,
CURRICULUM_PUBLISH, CURRICULUM_ARCHIVE, CURRICULUM_RESTORE,

PROGRAM_CURRICULUM_VIEW, PROGRAM_CURRICULUM_CREATE,
PROGRAM_CURRICULUM_EDIT, PROGRAM_CURRICULUM_DELETE,
PROGRAM_CURRICULUM_ACTIVATE, PROGRAM_CURRICULUM_DEACTIVATE,
PROGRAM_CURRICULUM_ARCHIVE, PROGRAM_CURRICULUM_RESTORE,

CURRICULUM_GRADE_SUBJECT_VIEW, CURRICULUM_GRADE_SUBJECT_CREATE,
CURRICULUM_GRADE_SUBJECT_EDIT, CURRICULUM_GRADE_SUBJECT_DELETE,
CURRICULUM_GRADE_SUBJECT_ACTIVATE, CURRICULUM_GRADE_SUBJECT_DEACTIVATE,

EDUCATION_SYSTEM_VIEW,

SUBJECT_VIEW, SUBJECT_MANAGE,
SUBJECT_TYPE_VIEW, SUBJECT_TYPE_MANAGE,
LEARNING_AREA_VIEW, LEARNING_AREA_MANAGE,
TAG_VIEW, TAG_MANAGE,

GRADE_SCALE_VIEW, GRADE_SCALE_MANAGE,
GRADE_VALUE_VIEW, GRADE_VALUE_MANAGE,
GRADE_RULE_VIEW, GRADE_RULE_MANAGE,

GRADE_LEVEL_VIEW, GRADE_LEVEL_CREATE, GRADE_LEVEL_EDIT,
GRADE_LEVEL_SOFT_DELETE, GRADE_LEVEL_ACTIVATE,
GRADE_LEVEL_DEACTIVATE, GRADE_LEVEL_EXPORT,

CLASS_TEMPLATE_VIEW, CLASS_TEMPLATE_MANAGE,
CLASS_LETTER_VIEW, CLASS_LETTER_MANAGE
```

### GAMIFICATION

```
ACHIEVEMENT_VIEW, ACHIEVEMENT_MANAGE,
REWARD_VIEW, REWARD_MANAGE,
TITLE_VIEW, TITLE_MANAGE,
GAMIFICATION_RULE_VIEW, GAMIFICATION_RULE_MANAGE
```

### AUDIT

```
AUDIT_VIEW, AUDIT_EXPORT
```

### REPORTS

```
REPORT_VIEW, REPORT_GENERATE
```

### SETTINGS

```
SETTINGS_VIEW, SETTINGS_EDIT,
SYSTEM_HEALTH_VIEW,
SYSTEM_ADMIN_VIEW, SYSTEM_ADMIN_CREATE, SYSTEM_ADMIN_EDIT,
SYSTEM_ADMIN_DELETE, SYSTEM_ADMIN_RESEND_INVITATION,
ACCESS_RECOVERY_VIEW, ACCESS_RECOVERY_RESET_PASSWORD
```

### Infrastructure Permissions (not mapped to any module)

These permissions are infrastructure-level and will be removed in a future cleanup:

```
SYSTEM_WORKSPACE_ACCESS, ADMIN_WORKSPACE_ACCESS,
CONTENT_WORKSPACE_ACCESS, TEACHER_WORKSPACE_ACCESS,
STUDENT_WORKSPACE_ACCESS, PARENT_WORKSPACE_ACCESS
```

---

## Resolution Algorithm

```java
// O(n) where n = number of user permissions
public Set<ApplicationModule> resolve(Set<String> permissions) {
    return permissions.stream()
        .map(PERMISSION_TO_MODULE::get)
        .filter(Objects::nonNull)
        .collect(Collectors.toSet());
}
```

For each permission the user has, look up its module in a pre-built map.
Collect unique modules.

---

## IdentityResponse Contract

```json
{
  "id": 1,
  "username": "admin",
  "displayName": "System Administrator",
  "email": "admin@schoolpoint.local",
  "status": "ACTIVE",
  "gender": null,
  "avatarUrl": null,
  "emailVerified": true,
  "mustChangePassword": false,
  "createdAt": "2026-01-01T00:00:00Z",
  "primaryRole": "SYSTEM_ADMIN",
  "roles": ["SYSTEM_ADMIN"],
  "defaultWorkspace": "system",
  "permissions": ["USER_VIEW", "AUDIT_VIEW", ...]
}
```

**Note:** `modules` are NOT returned by the API. They are computed on the frontend from `permissions` using the same `ApplicationModuleResolver` mapping.

---

## Workspace → defaultWorkspace

The `defaultWorkspace` field is determined by the user's primary role via `WorkspacePolicy`:

| Role | defaultWorkspace |
|------|-----------------|
| SYSTEM_ADMIN | `system` |
| ADMINISTRATOR | `admin` |
| CONTENT_MANAGER | `content` |
| TEACHER | `teacher` |
| STUDENT | `student` |
| PARENT | `parent` |

---

## Validation

`ApplicationModuleCoverageTest` ensures:

1. Every active PermissionCode belongs to exactly one ApplicationModule
2. Every ApplicationModule has at least one permission
3. No permission is mapped to multiple modules
4. Workspace access permissions are excluded (infrastructure)

---

## Principles

1. **Permission is the only source of truth for authorization.** Modules are purely navigational.
2. **Backend computes modules from permissions.** Frontend uses the same mapping.
3. **Workspace is UI shell only.** It determines layout, theme, URL prefix — not access.
4. **Each permission belongs to exactly one module.** No overlaps, no gaps.
5. **Infrastructure permissions are excluded.** `*_WORKSPACE_ACCESS` permissions are not part of any module.
