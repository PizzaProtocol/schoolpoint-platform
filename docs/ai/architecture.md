# SchoolPoint Architecture

## Current Implementation

### Project Identity

SchoolPoint is a digital educational ecosystem focused on learning, student progress, motivation, analytics, educational content, and interaction between students, teachers, parents, and school administrators.

It is **not** a school electronic diary or ERP system. It complements existing systems (Dnevnik.ru / MESH) and provides an educational layer.

### Technology Stack

**Backend:**
- Java 21
- Spring Boot 3.4.4
- Spring Security (JWT, stateless)
- Hibernate/JPA
- PostgreSQL
- Flyway 10.15.0
- JJWT 0.12.6
- MapStruct 1.6.3
- JaVers 7.7.0 (audit diff)
- ArchUnit 1.4.2

**Frontend:**
- React 19
- TypeScript ~6.0
- Vite 8
- MUI 6 (Material UI)
- Zustand 5 (state management)
- React Query 5 (TanStack Query)
- React Router 7
- React Hook Form 7 + Zod (forms)
- Axios (HTTP)
- Framer Motion (animations)
- DnD Kit (drag-and-drop)
- MathLive + KaTeX (math rendering)
- Playwright (E2E), Vitest (unit)

### High-Level Architecture

```
Frontend (React SPA)
    ↓ HTTP/JSON (JWT Bearer)
Backend (Spring Boot)
    ↓ JPA/Hibernate
Database (PostgreSQL)
    ↑ Flyway migrations
```

### Backend Package Structure

Root: `ru.ildar.schoolpoint`

Key packages:
- `auth/` — Authentication (JWT, login, identity)
- `authorization/` — PBAC (permissions, roles, object-level)
- `user/` — User management
- `education/` — Content hierarchy (programs, topics, lessons, activities)
- `assessment/` — Quizzes, questions, answers
- `gamification/` — XP, rewards, achievements, titles
- `audit/` — Tamper-evident audit trail
- `navigation/` — Server-driven sidebar navigation
- `media/` — File upload/download
- `approval/` — Approval workflows
- `cmf/` — Content management framework (drafts, moderation)
- `onboarding/` — First-run experience
- `i18n/` — Internationalization
- `grade/` — Grading system
- `delegation/` — Permission delegation

### Content Hierarchy

```
Education System
  → Program
    → ProgramGrade (program + grade level)
      → ProgramGradeSubject (program + grade + subject)
        → Topic
          → Lesson
            → Activity
              → Question

Reusable library:
  Exercise (referenced by Activity)
  Quiz (referenced by HomeworkItem)
```

### Key Architectural Decisions

1. **PBAC (Permission-Based Access Control)** with 160+ granular permissions
2. **Object-level authorization** mandatory for all user-owned content
3. **Workspace-based routing** (6 workspaces: system, admin, content, teacher, student, parent)
4. **Server-driven navigation** with client-side augmentation
5. **Copy-on-Write** for published programs (ADR-014)
6. **Hash-chain audit trail** with SHA-256 tamper evidence
7. **Versioned lesson documents** with JSONB AST storage
8. **Plugin-based block registry** for lesson editor

### Single Role Per User

Each user has exactly one primary role:
- SYSTEM_ADMIN — platform superuser (all permissions)
- ADMINISTRATOR — school administrator
- CONTENT_MANAGER — curriculum/content manager
- TEACHER — teacher
- STUDENT — student
- PARENT — parent/guardian

### Workspace Mapping

| Role | Workspace | Path prefix |
|------|-----------|-------------|
| SYSTEM_ADMIN | system | /system |
| ADMINISTRATOR | admin | /admin |
| CONTENT_MANAGER | content | /content |
| TEACHER | teacher | /teacher |
| STUDENT | student | /student |
| PARENT | parent | /parent |

## Historical Decisions

- The project previously used SQLite; now PostgreSQL-only.
- Tenant architecture was implemented (V75-V92) then removed (V90).
- Curriculum table was dropped (V131), replaced by direct FK from topic to program_grade_subject.
- GradeSubject table was dropped (V131), replaced by program_grade_subject.
- Grading subsystem was dropped (V132): course, grades, grade_rules tables removed.
- Chapter table was dropped (V119).

## Known Issues

- SecurityDebugController exposed in production without profile restriction.
- SetupController lacks @PreAuthorize annotations.
- No brute-force protection on login endpoint.
- CORS allows all headers (`*`).

## Needs Verification

- Whether all object-level authorization checks are in place for all endpoints.
- Whether ContentManager role has appropriate security regression tests.
