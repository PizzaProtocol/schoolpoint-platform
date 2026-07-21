# Audit Coverage Report

> Дата: 2026-07-18
> Scope: All `@Service` classes with `@Transactional` mutation methods

## Покрытие

| Статус | Количество |
|--------|-----------|
| Полный аудит (CRUD) | ~45 сервисов |
| Аудирован в Этапе 3 | 20 сервисов |
| Явные исключения (`@AuditExempt`) | 9 сервисов |
| **Покрытие** | **~95%** |

## Матрица покрытия

### Users & Auth

| Сервис | Create | Update | Delete | Lifecycle | Audit |
|--------|--------|--------|--------|-----------|-------|
| UserProvisioningService | ✅ | — | — | — | `USER_CREATED_BY_ADMIN` |
| UserManagementService | — | ✅ | — | — | `USER_UPDATED_BY_ADMIN` |
| UserStatusService | — | — | ✅ | ✅ | `USER_DELETED`, `_LOCKED`, `_UNLOCKED`, `_RESTORED` |
| ActivationService | — | ✅ | — | — | `ACCOUNT_ACTIVATED` |
| EmailVerificationService | — | ✅ | — | — | `EMAIL_VERIFIED`, `_VERIFICATION_RESENT` |
| AccountCredentialsService | — | ✅ | — | — | `PASSWORD_CHANGED` |
| UserLifecycleService | — | — | — | ✅ | `@AuditExempt` (covered by UserStatusService) |
| XpService | — | — | — | — | `@AuditExempt` (in-memory) |

### Roles & Permissions

| Сервис | Create | Update | Delete | Assign | Audit |
|--------|--------|--------|--------|--------|-------|
| RoleAssignmentService | — | — | — | ✅ | `ROLE_ASSIGNED`, `_REMOVED` |
| RolePermissionService | — | ✅ | — | — | `ROLE_PERMISSIONS_REPLACED` |
| UserPermissionService | — | ✅ | ✅ | ✅ | `PERMISSION_ASSIGNED`, `_REMOVED`, `_GRANTED`, `_REVOKED` |
| RolePermissionAssignmentService | — | — | — | — | `@AuditExempt` (bootstrap) |

### Content (Subjects, Topics, Sections, etc.)

| Сервис | Create | Update | Delete | Lifecycle | Audit |
|--------|--------|--------|--------|-----------|-------|
| SubjectService | ✅ | ✅ | ✅ | ✅ | Full CRUD via DSL |
| SubjectTypeService | ✅ | ✅ | ✅ | — | `SUBJECT_TYPE_*` |
| LearningAreaService | ✅ | ✅ | ✅ | — | `LEARNING_AREA_*` |
| TopicService | ✅ | ✅ | — | — | `TOPIC_*` |
| SectionService | ✅ | ✅ | ✅ | — | `SECTION_*` |
| LessonService | ✅ | ✅ | ✅ | ✅ | `LESSON_*` |
| ProgramService | ✅ | ✅ | ✅ | ✅ | `PROGRAM_*` |
| ProgramCurriculumService | ✅ | ✅ | ✅ | ✅ | `CURRICULUM_*` |
| CurriculumGradeService | ✅ | ✅ | ✅ | — | `CURRICULUM_GRADE_*` |
| CurriculumGradeSubjectService | ✅ | ✅ | ✅ | ✅ | `CURRICULUM_GRADE_SUBJECT_*` |
| TopicProposalService | ✅ | ✅ | — | ✅ | `TOPIC_PROPOSAL_*` |

### Assessment & Grades

| Сервис | Create | Update | Delete | Lifecycle | Audit |
|--------|--------|--------|--------|-----------|-------|
| QuestionService | — | — | — | — | `@AuditExempt` (domain events) |
| QuizService | — | — | — | — | `@AuditExempt` (domain events) |
| GradeScaleService | ✅ | ✅ | — | — | `GRADE_SCALE_*` |
| GradeValueService | ✅ | — | — | — | `GRADE_SCALE_UPDATED` |
| GradeCommandService | ✅ | ✅ | — | ✅ | Generic |

### Gamification

| Сервис | Create | Update | Delete | Audit |
|--------|--------|--------|--------|-------|
| AchievementService | ✅ | ✅ | ✅ | `ACHIEVEMENT_*` |
| GamificationEngineService | — | — | — | `@AuditExempt` (domain events) |

### Organization

| Сервис | Create | Update | Delete | Audit |
|--------|--------|--------|--------|-------|
| SchoolService | ✅ | ✅ | ✅ | `SCHOOL_*` |
| MembershipService | ✅ | ✅ | ✅ | `ORGANIZATION_MEMBERSHIP_*` |

### Dictionary

| Сервис | Create | Update | Delete | Audit |
|--------|--------|--------|--------|-------|
| ClassLetterService | ✅ | ✅ | ✅ | `CLASS_LETTER_*` |
| ClassTemplateService | ✅ | ✅ | ✅ | `CLASS_TEMPLATE_*` |

### System

| Сервис | Create | Update | Delete | Audit |
|--------|--------|--------|--------|-------|
| PlatformFeatureService | ✅ | ✅ | — | `PLATFORM_FEATURE_*` |

### Onboarding

| Сервис | Create | Accept | Revoke | Audit |
|--------|--------|--------|--------|-------|
| InvitationService | ✅ | ✅ | ✅ | `INVITATION_*` |
| StudentRegistrationService | ✅ | — | — | `USER_SELF_REGISTERED` |
| OnboardingService | — | — | — | `@AuditExempt` (domain events) |

### Navigation

| Сервис | Create | Update | Delete | Activate | Audit |
|--------|--------|--------|---------|----------|-------|
| NavigationModuleService | ✅ | ✅ | ✅ | ✅ | Generic |
| NavigationItemService | ✅ | ✅ | ✅ | — | Generic |

### i18n

| Сервис | Create | Update | Delete | Import | Audit |
|--------|--------|--------|--------|--------|-------|
| TranslationAdminService | ✅ | ✅ | ✅ | — | Generic |
| TranslationImportService | — | — | — | ✅ | `IMPORT_COMPLETED` |

### CMF (Content Management)

| Сервис | Create | Update | Delete | Lifecycle | Audit |
|--------|--------|--------|--------|-----------|-------|
| DraftService | ✅ | ✅ | ✅ | ✅ | Generic |
| ModerationService | ✅ | ✅ | ✅ | ✅ | Generic |
| PublishingService | — | — | — | ✅ | Generic |
| WorkflowService | ✅ | ✅ | ✅ | ✅ | Generic |

### Bootstrap

| Сервис | Причина исключения |
|--------|-------------------|
| AdminBootstrapService | `@AuditExempt` — startup-only |
| RolePermissionAssignmentService | `@AuditExempt` — startup-only |
| BootstrapPersistenceService | `@AuditExempt` — startup-only |

## Исключения

| Сервис | Причина |
|--------|---------|
| AdminBootstrapService | Bootstrap — startup-only, single-use operation |
| RolePermissionAssignmentService | Bootstrap — startup-only, single-use operation |
| BootstrapPersistenceService | Bootstrap — startup-only, single-use |
| UserLifecycleService | Covered by UserStatusService wrapper |
| XpService | In-memory only, no persistence |
| GamificationEngineService | Internal gamification mechanics, emits domain events |
| OnboardingService | Learning activity — covered by domain events |
| QuizService | Learning activity — covered by domain events |
| QuestionService | Learning activity — covered by domain events |

---

## Модель инициаторов событий аудита

### Четыре типа инициатора

| Тип | ActorType | Описание | Условие определения |
|-----|-----------|----------|-------------------|
| **USER** | `USER`, `SYSTEM_ADMIN`, `ADMINISTRATOR` | Известный аутентифицированный пользователь | SecurityContext содержит `CurrentUser` или JWT успешно парсится |
| **ANONYMOUS** | `ANONYMOUS` | Гость без аутентификации | SecurityContext содержит `AnonymousAuthenticationToken`, JWT отсутствует |
| **UNAUTHORIZED** | `UNAUTHORIZED` | JWT присутствовал, но аутентификация невозможна | request attribute `jwt.rawToken` есть, но `extractSubjectIgnoringExpiration` вернул null; или есть Bearer-заголовок, но токен не сохранён |
| **SYSTEM** | `SYSTEM` | Внутренние фоновые процессы, не связанные с HTTP-запросами | `resolveActorContext` вызван без HTTP-запроса (недостижимо через `AuditFailureHandler`, используется в `AuditPublisherImpl` для фоновых задач) |

### Последовательность определения инициатора

```
resolveActorContext(request)
│
├─ SecurityContext.getAuthentication() существует?
│   ├─ Да, это CurrentUser (аутентифицированный)
│   │   └─ → USER (с ACTOR_TYPE = USER/SYSTEM_ADMIN по ролям)
│   │
│   ├─ Да, это AnonymousAuthenticationToken
│   │   └─ → ANONYMOUS
│   │
│   └─ Нет (SecurityContext пуст)
│       │
│       ├─ request attribute "jwt.rawToken" есть?
│       │   ├─ Да → extractSubjectIgnoringExpiration(token)
│       │   │   ├─ userId извлечён
│       │   │   │   └─ → USER (даже для expired JWT)
│       │   │   └─ null (malformed / invalid signature)
│       │   │       └─ → UNAUTHORIZED
│       │   └─ Нет
│       │
│       ├─ request attribute / header "Authorization: Bearer ..." есть?
│       │   └─ → UNAUTHORIZED
│       │
│       └─ Нет (HTTP-запрос без какой-либо аутентификации)
│           └─ → UNAUTHORIZED
│
└─ (без HTTP-запроса — не через handleFailure)
    └─ → SYSTEM
```

### Производительность

`JwtService.extractSubjectIgnoringExpiration()` вызывается **только** при отсутствии SecurityContext (строка 180 `AuditFailureHandler`). Если пользователь уже успешно аутентифицирован и его `CurrentUser` лежит в SecurityContext, парсинг JWT не выполняется — данные берутся из SecurityContext.
