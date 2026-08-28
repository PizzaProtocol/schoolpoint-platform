# Backend Architecture

## Current Implementation

### Stack

- Java 21, Spring Boot 3.4.4
- Spring Security (stateless JWT)
- Hibernate/JPA, PostgreSQL, Flyway 10.15.0
- JJWT 0.12.6 (HS256)
- MapStruct 1.6.3
- JaVers 7.7.0
- ArchUnit 1.4.2
- Resilience4j 2.3.0
- Apache POI 5.4.0 (Excel)
- springdoc-openapi 2.7.0

### Package Structure

```
ru.ildar.schoolpoint
├── auth/              Authentication (JWT, login, identity, filters)
├── authorization/     PBAC (permissions, roles, object-level checks)
├── user/              User CRUD, profiles, provisioning
├── identity/          Login, registration, password reset
├── education/         Content hierarchy (programs, topics, lessons, activities)
├── assessment/        Quizzes, questions, answers, attempts
├── gamification/      XP, rewards, achievements, titles
├── audit/             Tamper-evident audit trail
├── navigation/        Server-driven sidebar
├── media/             File upload/download
├── approval/          Approval workflows
├── cmf/               Content management (drafts, moderation)
├── onboarding/        First-run experience
├── i18n/              Internationalization
├── grade/             Grading system
├── delegation/        Permission delegation
├── dictionary/        Reference data (subjects, grade levels, etc.)
├── school/            School entities
├── organization/      Multi-tenancy organizations
├── config/            Security, JWT, CORS configuration
├── bootstrap/         Initial setup, admin bootstrap
├── setup/             First-run setup controller
├── developer/         Developer mode
├── feature/           Feature flags
└── common/            Base entities, exceptions, outbox
```

### Layered Architecture

```
Controller (@RestController, @PreAuthorize)
    ↓
Application/Query/Command Service (@Service)
    ↓
Domain Service / Policy
    ↓
Repository (Spring Data JPA)
    ↓
Database (PostgreSQL)
```

### Key Controllers

| Controller | Base Path | Purpose |
|-----------|-----------|---------|
| IdentityController | /api/v1/identity | Login, me |
| UserController | /api/v1/users | User CRUD |
| ProgramController | /api/v1/programs | Program CRUD |
| TopicController | /api/v1/topics | Topic CRUD |
| LessonController | /api/v1/lessons | Lesson CRUD |
| LessonDocumentController | /api/v1/lessons/{id}/document | Document CRUD |
| ActivityController | /api/v1/activities | Activity CRUD |
| ExerciseController | /api/v1/exercises | Exercise library |
| HomeworkController | /api/v1/homework | Homework CRUD |
| QuizController | /api/v1/quizzes | Quiz listing |
| QuestionBankController | /api/v1/questions | Question CRUD |
| MediaAssetController | /api/v1/assets | File upload/download |
| AuditQueryController | /api/v1/admin/audit | Audit search/export |
| NavigationController | /api/navigation | Sidebar tree |
| NavigationAdminController | /api/v1/admin/navigation | Navigation CRUD |
| StaffController | /api/v1/admin/staff | Staff management |
| GrantController | /api/v1/delegation/grants | Permission delegation |

### CQRS Pattern

Many modules use Command/Query separation:
- `HomeworkCommandService` / `HomeworkQueryService`
- `QuestionCommandService` / `QuestionQueryService`
- `GradeCommandService` / `GradeQueryService`

### Object-Level Authorization Patterns

1. **AuthorizationService.requireOwnership()** — checks `currentUser.userId().equals(resourceOwnerId)`
2. **LessonAccessGuard** — direct ownership check on lessons
3. **GradeAuthorizationChecker/Policy** — role-based bypass + ownership checks
4. **EditableStructureService** — validates structure editability

### DTO Pattern

All API contracts use DTOs:
- Request DTOs for input validation
- Response DTOs for output
- `@Valid` annotations on controller parameters
- MapStruct mappers for entity↔DTO conversion

## Historical Decisions

- Previous backend path was on a developer machine; now in monorepo structure.
- SQLite was used historically; current architecture is PostgreSQL-only.
- Spring Boot version was previously noted as 3.4.4 — confirmed current.

## Known Issues

- SecurityDebugController exposes authorities to any authenticated user.
- Excessive diagnostic logging at INFO level in production code.
- `@RequireRole` annotation exists but has no aspect implementation.
- OWNERSHIP_BYPASS authority exists in code but is never defined in PermissionCode.

## Needs Verification

- Whether all controllers have proper @PreAuthorize annotations.
- Whether all services that return user-owned content filter by ownership.
