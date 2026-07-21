# Role Matrix Specification

> **Architecture decision record.**
> Permission-to-role mapping is an **architectural decision**, not an automatic derivation.
> This document defines the *principles* of assignment. The actual mapping lives in
> Flyway migrations (`role_permissions` seed data), verified by CI.

---

## Principles

1. **Permission Catalog does not know about roles.**
   The catalog defines *what* permissions exist. Roles define *who* gets them.
   These are two independent layers.

2. **Every role has a single workspace.**
   Workspace is derived from permissions via `WorkspaceResolver`, not assigned directly.

3. **SYSTEM_ADMIN gets every ACTIVE permission through `role_permissions`.**
   No bypass, no `if (role == SYSTEM_ADMIN)`. The database is the single source of truth.

4. **No role gets DEPRECATED permissions.**
   DEPRECATED permissions exist only for backward compatibility during migration.
   They are not assigned to any role.

5. **Protected permissions are defined in `security-policy.md`.**
   Not in this document.

---

## Role Definitions

### SYSTEM_ADMIN

| Field | Value |
|---|---|
| Purpose | Full platform control. System configuration, security, all domains. |
| Workspace | SYSTEM_WORKSPACE |
| Permission assignment | **All ACTIVE permissions** via `role_permissions` |
| Owner | Security Team |
| Constraints | Cannot be created via provisioning. Only via `POST /api/v1/setup/initial-admin` or `POST /api/v1/admin/system-admins` with `SYSTEM_ADMIN_CREATE`. |

### ADMINISTRATOR

| Field | Value |
|---|---|
| Purpose | Platform administration. User management, roles, audit, settings. |
| Workspace | ADMIN_WORKSPACE |
| Permission assignment | USERS + SECURITY + AUDIT + SETTINGS + DASHBOARD + ORGANIZATION + ACCESS_RECOVERY |
| Owner | Security Team |
| Constraints | Cannot modify SYSTEM_ADMIN accounts. Cannot delete last ADMINISTRATOR. |

### CONTENT_MANAGER

| Field | Value |
|---|---|
| Purpose | Content lifecycle management. Curriculum, quizzes, questions, programs. |
| Workspace | CONTENT_WORKSPACE |
| Permission assignment | All CONTENT + CURRICULUM + PROGRAM + QUIZ + QUESTION permissions with CREATE, EDIT, PUBLISH, ARCHIVE actions |
| Owner | Content Team |
| Constraints | Cannot manage users, roles, or security settings. |

### TEACHER

| Field | Value |
|---|---|
| Purpose | Classroom instruction. Grade management, lesson delivery, quiz assignment. |
| Workspace | TEACHER_WORKSPACE |
| Permission assignment | GRADE (create, edit for own courses) + QUIZ_ATTEMPT + QUESTION_VIEW + LESSON_VIEW + TOPIC_VIEW + COURSE_VIEW |
| Owner | Content Team |
| Constraints | Cannot publish content. Cannot manage users. Grade scope limited to own courses. |

### STUDENT

| Field | Value |
|---|---|
| Purpose | Learning. Taking quizzes, viewing own grades, answering questions. |
| Workspace | STUDENT_WORKSPACE |
| Permission assignment | QUIZ_ATTEMPT + GRADE_VIEW (own) + ONBOARDING_ANSWER + LESSON_VIEW + TOPIC_VIEW |
| Owner | Content Team |
| Constraints | Cannot create content. Cannot view other students' grades. |

### PARENT

| Field | Value |
|---|---|
| Purpose | Monitoring child's progress. Viewing grades and student profiles. |
| Workspace | PARENT_WORKSPACE |
| Permission assignment | GRADE_VIEW (child) + STUDENT_PROFILE_VIEW |
| Owner | Content Team |
| Constraints | Can only view their own children's data. Cannot edit any data. |

---

## Future Roles

The following roles are **not yet implemented** but are reserved in the architecture:

| Role | Purpose | Workspace | Owner |
|---|---|---|---|
| MODERATOR | Content moderation, approving proposals | CONTENT_WORKSPACE | Content Team |
| PARENT_TEACHER | Hybrid: parent who is also a teacher | TEACHER_WORKSPACE | Content Team |
| SCHOOL_ADMIN | Per-school administration | ADMIN_WORKSPACE | Security Team |

---

## Validation Rules

Every CI run checks:

1. Each role in the database has a corresponding entry in this document.
2. Each role's permissions are a subset of active catalog permissions.
3. No DEPRECATED permission is assigned to any role.
4. SYSTEM_ADMIN has every ACTIVE permission.
