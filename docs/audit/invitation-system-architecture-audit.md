# Аудит архитектуры SchoolPoint для внедрения системы приглашений

**Дата:** 2024-11-28  
**Версия:** 1.0  
**Автор:** AI Assistant  

---

## 1. Краткое заключение

**Общий вердикт:** Архитектура SchoolPoint **готов** к внедрению системы приглашений, так как **базовая инфраструктура уже существует**. В проекте уже реализована базовая система приглашений (`Invitation`, `InvitationService`, `InvitationController`) в контексте `onboarding`. Однако текущая реализация имеет **критические ограничения** относительно новой согласованной модели (TRIAL/REGISTRATION, PERSONAL/GROUP, разделение сроков действия и Trial, атомарное ограничение Group, отсутствие автоматических связей с классами).

**Ключевые выводы:**
1. ✅ Регистрация пользователей работает через `IdentityService.createUser()` + `UserCreator` + `UserFactory` с политиками `UserCreationPolicy`.
2. ✅ Авторизация основана на JWT (`JwtService`, `JwtAuthenticationProvider`), токен содержит `userId`, `tokenVersion`, роли.
3. ✅ Digital Identity = профили (`StudentProfileEntity`, `TeacherProfileEntity`, `ParentProfileEntity`) ссылаются на `UserEntity` через `@MapsId`.
4. ✅ RBAC: `RoleCode` (SYSTEM_ADMIN, ADMINISTRATOR, TEACHER, STUDENT, PARENT) + `MembershipRole` (организационные). Разрешения через `PermissionService` (role_permissions + user_permission_assignments + grants).
5. ✅ База данных: схемы миграций V1-V200+, есть таблица `invitations` (V3).
6. ✅ Frontend: маршрутизация через `routes.ts`, Guard-ы, SessionManager, RBAC utils.
7. ✅ Аудит: DSL `Audit` + `AuditEventType` (включая INVITATION_*).

**Блокирующие проблемы для новой модели:**
- Отсутствуют типы `TRIAL`/`REGISTRATION` и способы `PERSONAL`/`GROUP` в `InvitationType`.
- Нет разделения `expiresAt` (срок действия приглашения) и `trialDuration` (длительность Trial).
- Нет атомарного счетчика использований для Group Invitation.
- Отсутствует механизм сохранения Digital Identity при переходе Trial → Registration (текущая логика создаёт пользователя заново).
- `organization_id` в таблице `invitations` — `BIGINT`, а в коде ожидается `Long` (но организации — UUID). Несоответствие.
- Публичная регистрация студента (`StudentRegistrationService`) работает **без приглашения** — противоречит сценарию «только по приглашению».

---

## 2. Текущая архитектура регистрации

### 2.1. Точки входа (Endpoints)

| Endpoint | Controller | Метод | Назначение |
|---|---|---|---|
| `POST /api/v1/identity/login` | `IdentityController` | `login()` | Аутентификация |
| `POST /api/v1/onboarding/student/register` | `StudentRegistrationController` | `register()` | **Публичная регистрация студента** |
| `POST /api/v1/onboarding/invitations/accept` | `InvitationController` | `acceptInvitation()` | Принятие приглашения (Teacher/Parent/Admin) |
| `POST /api/v1/identity` | `IdentityController` | `createUser()` | Внутренний, через `UserCreationContext` |

**Ключевой вывод:** Публичная регистрация студента **не требует приглашения** (`StudentRegistrationService.register()` вызывает `identityService.createUser()` напрямую). Это противоречит сценарию 1 («только по приглашению»).

### 2.2. Сервисы создания пользователя

**Цепочка вызовов:**
```
StudentRegistrationController.register()
  → StudentRegistrationService.register()
    → IdentityService.createUser(CreateUserCommand, UserCreationContext.STUDENT_REGISTRATION)
      → UserIdentityValidator.validateUniqueness(email, username)
      → PasswordService.createPasswordHash()
      → UserFactory.create(UserCreationSpec, IdentityRegistrationPolicy)
      → UserCreator.create(spec, policy, initialRole)
        → RoleRepository.findByCode(RoleCode.STUDENT)
        → UserRepository.save()
        → UserPreferenceService.createDefaultPreferences()
```

**Политики создания (`UserCreationPolicy`):**
- `IdentityRegistrationPolicy` — для регистрации через identity (email verification required)
- `ActiveUserCreationPolicy` — активный пользователь сразу
- `BootstrapAdminCreationPolicy` — bootstrap админ
- `SystemAdminCreationPolicy` — системный админ
- `ProvisioningCreationPolicy` — провижининг

**InitialRoleResolver** маппит `UserCreationContext` → `RoleCode`:
- `STUDENT_REGISTRATION` → `STUDENT`
- `INVITATION_TEACHER` → `TEACHER`
- `INVITATION_PARENT` → `PARENT`
- `INVITATION_ADMIN` → `ADMINISTRATOR`

### 2.3. Проверки при регистрации
1. `UserIdentityValidator.validateUniqueness()` — уникальность email/username (нормализация + `UserRepository.existsBy...`).
2. `UserCreator` — ловит `DataIntegrityViolationException` (SQLState 23505) → `DuplicateException`.
3. `IdentityRegistrationPolicy` — устанавливает `UserStatus.PENDING_EMAIL_VERIFICATION` если email есть.

### 2.4. Обработка ошибок
- `DuplicateException` — 409 Conflict
- `BusinessException` — 400 Bad Request
- `UnauthorizedException` — 401
- Транзакционность: `@Transactional` на сервисах оркестрации.

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/identity/application/service/IdentityService.java` (метод `createUser`)
- `backend/src/main/java/ru/ildar/schoolpoint/user/service/UserCreator.java`
- `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserFactory.java`
- `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserCreationPolicy.java` + имплементации
- `backend/src/main/java/ru/ildar/schoolpoint/user/identity/UserIdentityValidator.java`
- `backend/src/main/java/ru/ildar/schoolpoint/user/identity/InitialRoleResolver.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/StudentRegistrationService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/controller/StudentRegistrationController.java`

---

## 3. Текущая архитектура авторизации

### 3.1. JWT токены
**JwtService** (`backend/src/main/java/ru/ildar/schoolpoint/config/JwtService.java`):
- HS256, Base64-encoded secret (min 32 bytes)
- Claims: `sub` (userId), `tokenVersion`, `tokenType` (ACCESS), `iss`, `aud`, `iat`, `exp`, `jti`
- TTL: конфигурируемый (max 30 дней)
- `generateAccessToken(UserEntity)` — включает `tokenVersion` из сущности

### 3.2. Аутентификация
**JwtAuthenticationProvider** (`backend/src/main/java/ru/ildar/schoolpoint/auth/security/JwtAuthenticationProvider.java`):
1. Парсит JWT → `JwtClaims` (userId, tokenVersion)
2. `UserRepository.findByIdWithRole(userId)` — загружает пользователя с ролью
3. `AccountStatusValidator.validateActive(user)` — проверка `canLogin()`, не blocked/deleted/pending
4. `validateTokenVersion(user, claims.tokenVersion())` — инвалидация при смене пароля
4. `RoleAuthorityConverter.toAuthorities(user)` → `ROLE_<CODE>` + permissions
5. Возвращает `JwtAuthenticationToken(CurrentUser, jwt, authorities)`

### 3.3. CurrentUser
**CurrentUser** (`backend/src/main/java/ru/ildar/schoolpoint/auth/model/CurrentUser.java`):
```java
record CurrentUser(Long userId, String username, boolean mustChangePassword, String displayName, List<String> roles)
```
Заполняется в `JwtAuthenticationProvider.buildPrincipal()`.

### 3.4. Доступ к CurrentUser в контроллерах
- `@CurrentUser` annotation + `CurrentUserArgumentResolver` → из `SecurityContextHolder`
- `CurrentUserProvider` (SpringSecurityCurrentUserProvider) — для сервисов

### 3.5. Сессии
**Stateless JWT** — нет серверных сессий. `tokenVersion` в пользователе позволяет инвалидировать все токены при смене пароля/блокировке.

### 3.6. Защита эндпоинтов
- `SecurityOperationRegistry` — маппинг эндпоинтов → capabilities
- `MustChangeAuthorizationManager` — принудительная смена пароля
- Ролевые проверки через `@PreAuthorize` / `@RequireRole` + `PermissionService`

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/config/JwtService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/security/JwtAuthenticationProvider.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/security/JwtAuthenticationToken.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/security/RoleAuthorityConverter.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/security/AccountStatusValidator.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/model/CurrentUser.java`
- `backend/src/main/java/ru/ildar/schoolpoint/auth/web/CurrentUserArgumentResolver.java`
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/provider/impl/SpringSecurityCurrentUserProvider.java`

---

## 4. Архитектура Digital Identity

### 4.1. Что такое Digital Identity в SchoolPoint
**Digital Identity ≠ отдельная сущность.** Это агрегат из:
1. **UserEntity** — базовая учётная запись (username, email, passwordHash, displayName, avatarUrl, gender, role, status)
2. **Профили** (OneToOne, `@MapsId` на `userId`):
   - `StudentProfileEntity` — XP, level, streak, classCode, schoolClass, titles, onboarding
   - `TeacherProfileEntity` — specialization, experienceYears, subjects, school
   - `ParentProfileEntity` — contactNotes, children (ParentStudentEntity), school
3. **Membership** — организационные роли (`MembershipRole`: MEMBER, STUDENT, TEACHER, PARENT, ADMIN)

### 4.2. Создание Digital Identity
- **Student:** `StudentRegistrationService.register()` → создаёт User + `StudentProfileEntity.create(user, classCode, starterXp, level)` + Membership(STUDENT)
- **Teacher/Parent/Admin:** `InvitationService.acceptInvitation()` → создаёт User (если нет) + Membership по типу приглашения. **Профили Teacher/Parent НЕ создаются автоматически** при принятии приглашения!

### 4.3. Сохранение при смене статуса (Trial → Registration)
**Механизм НЕ РЕАЛИЗОВАН.** Текущая логика `InvitationService.acceptInvitation()`:
```java
var existingUser = identityService.findUserByEmail(invitation.getEmail());
if (existingUser.isPresent()) {
    // Проверяет, что currentUser совпадает с existingUser
    // Использует СУЩЕСТВУЮЩЕГО пользователя
} else {
    // СОЗДАЁТ НОВОГО пользователя через identityService.createUser()
}
```
Если пользователь уже существует (например, создан через Trial), он **переиспользуется**. Профиль (Student/Teacher/Parent) сохраняется, так как он привязан к `userId`.

**Риск:** Нет явного понятия "Trial пользователь". Нет флага/статуса, отличающего Trial от полной регистрации. Переход реализуется как повторное принятие приглашения с другой ролью.

### 4.4. Аватар, интересы, характеристики
- `UserEntity.avatarUrl` — URL аватара
- `UserEntity.gender` — пол
- `StudentProfileEntity` — XP, level, streak, classCode, titles
- `TeacherProfileEntity` — specialization, experienceYears, subjects
- `ParentProfileEntity` — contactNotes, children

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserEntity.java`
- `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/StudentProfileEntity.java`
- `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/TeacherProfileEntity.java`
- `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/ParentProfileEntity.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/InvitationService.java` (acceptInvitation)
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/StudentRegistrationService.java`

---

## 5. Архитектура RBAC

### 5.1. Роли (RoleCode)
`backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/RoleCode.java`:
```java
SYSTEM_ADMIN(true),      // email required
ADMINISTRATOR(true),     // email required
CONTENT_MANAGER(true),
TEACHER(true),           // email required
STUDENT(false),          // email NOT required
PARENT(true)             // email required
```

### 5.2. Организационные роли (MembershipRole)
`backend/src/main/java/ru/ildar/schoolpoint/organization/domain/model/MembershipRole.java`:
```java
MEMBER, STUDENT, TEACHER, PARENT, ADMIN
```
**Важно:** Глобальная роль (`UserEntity.role`) ≠ организационная роль (`Membership.role`). У пользователя **одна глобальная роль**, но может быть много организационных членств.

### 5.3. Назначение ролей
- **Глобальная:** при создании пользователя через `InitialRoleResolver` → `UserCreator.setRole(RoleEntity)`
- **Организационная:** через `MembershipService.createMembership(orgId, userId, MembershipRole)` — вызывается из `InvitationService.acceptInvitation()` и `StudentRegistrationService.register()`

### 5.4. Проверка полномочий
**PermissionService** (`backend/src/main/java/ru/ildar/schoolpoint/authorization/permission/service/PermissionService.java`) — **Single source of truth**:
- `SYSTEM_ADMIN` → все активные разрешения из каталога
- Остальные роли → union of:
  1. `role_permissions` (роль → разрешения)
  2. `user_permission_assignments` (прямые назначения)
  3. Временные гранты (`permission_grants`)
  4. Workspace permission (derived from role)

**WorkspacePermissionResolver** — маппит роль → workspace permission (например, `TEACHER` → `TEACHER_WORKSPACE`).

### 5.5. Разделение системных и бизнес-полномочий
- **Системные:** `SYSTEM_ADMIN` (все разрешения), `ADMINISTRATOR` (управление платформой)
- **Бизнесовые:** `TEACHER`, `STUDENT`, `PARENT` — ограниченные наборы через `role_permissions`
- **Организационные:** через `MembershipRole` + `MembershipPolicy` (проверка `isAdmin`, `isTeacher`, `hasRole`)

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/RoleCode.java`
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/entity/RoleEntity.java`
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/permission/service/PermissionService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/permission/service/WorkspacePermissionResolver.java`
- `backend/src/main/java/ru/ildar/schoolpoint/organization/domain/model/MembershipRole.java`
- `backend/src/main/java/ru/ildar/schoolpoint/organization/application/service/MembershipService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/service/RoleAssignmentService.java`

---

## 6. Доменная модель и база данных

### 6.1. Ключевые сущности и связи

```
UserEntity (1) ────── (1) StudentProfileEntity
       │
       ├── (1) TeacherProfileEntity
       │
       ├── (1) ParentProfileEntity
       │
       ├── (N) Membership ── (N) Organization
       │
       ├── (N) UserPermissionAssignment ── (N) PermissionEntity
       │
       └── (N) PermissionGrant (temporary)
```

**Invitation (существующая):**
```sql
invitations (
  id BIGSERIAL PK,
  email VARCHAR(255) NOT NULL,
  type VARCHAR(20) NOT NULL,           -- TEACHER, PARENT, ADMIN
  organization_id BIGINT NOT NULL,     -- НЕ UUID! (организации имеют UUID PK)
  token VARCHAR(255) UNIQUE NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  created_by_user_id BIGINT NOT NULL,
  created_by_username VARCHAR(30),
  message VARCHAR(1000),
  expires_at TIMESTAMP NOT NULL,
  accepted_at, declined_at, revoked_at TIMESTAMP,
  accepted_by_user_id BIGINT,
  created_at, updated_at, version
)
```
**Проблема:** `organization_id BIGINT` а `organizations.id UUID`. В коде `InvitationService` принимает `Long organizationId`, но `MembershipService` конвертирует в `UUID.randomUUID()` — **баг/недоработка**.

### 6.2. Миграции
- `V1__create_security_schema.sql` — users, roles, permissions, role_permissions
- `V3__create_organizations_profiles.sql` — organizations, memberships, invitations, profiles
- `V10__create_onboarding_delegation_auth_audit.sql` — onboarding_questions, permission_grants, user_permission_assignments, email_change_requests, audit_events, outbox
- 200+ последующих миграций

### 6.3. Ограничения уникальности
- `users.username` UNIQUE
- `users.email` UNIQUE
- `invitations.token` UNIQUE
- `invitations` — **НЕТ** уникального индекса на (email, organization_id, status=PENDING) в БД (проверка только в сервисе)
- `memberships` UNIQUE (user_id, organization_id)

### 6.4. Транзакции
- `@Transactional` на уровне сервисов оркестрации (`IdentityService`, `InvitationService`, `StudentRegistrationService`, `MembershipService`)
- `UserCreator` — **не имеет** `@Transactional`, ожидает внешнюю транзакцию

### 6.5. Места для новой доменной модели приглашений
Логически — модуль `onboarding` (уже есть `domain/model/Invitation.java`, `domain/repository/InvitationRepository.java`, `application/service/InvitationService.java`). Новые сущности: `InvitationType` (расширить), `InvitationWay` (PERSONAL/GROUP), `TrialConfig` (duration), `GroupInvitationUsage` (counter).

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/Invitation.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/InvitationType.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/InvitationStatus.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/repository/InvitationRepository.java`
- `backend/src/main/resources/db/migration/V3__create_organizations_profiles.sql`

---

## 7. Frontend и маршрутизация

### 7.1. Страницы авторизации/регистрации
`frontend/src/features/auth/pages/`:
- `LoginPage.tsx` — логин
- `ForgotPasswordPage.tsx` — сброс пароля
- `ResetPasswordPage.tsx` — подтверждение сброса
- `ChangePasswordPage.tsx` — смена пароля
- `ChangePasswordRequiredPage.tsx` — принудительная смена
- `VerifyEmailPage.tsx` / `EmailConfirmationPage.tsx` — верификация email

### 7.2. Onboarding
`frontend/src/features/onboarding/`:
- `pages/OnboardingQuizPage.tsx` — викторина онбординга
- `components/OnboardingQuizForm.tsx`, `QuestionRenderer.tsx`
- `api/onboarding-api.ts` — API вызовы
- `hooks/useOnboardingQuiz.ts`, `useSubmitOnboardingQuiz.ts`

**Нет страницы принятия приглашения** (принимается через link с токеном → redirect на регистрацию/логин).

### 7.3. Маршрутизация
`frontend/src/app/router/routes.ts` — **Single source of truth**:
- Public: `/login`, `/forgot-password`, `/verify-email`, `/change-password`, `/reset-password`, `/onboarding`
- Workspace roots: `/system`, `/admin`, `/content`, `/teacher`, `/student`, `/parent`
- `WORKSPACE_HOME_ROUTES` маппит `WorkspaceId` → home route

### 7.4. Защищённые маршруты
- `AppRouter.tsx` — корневой роутер с провайдерами
- Guards через `AuthProvider`, `SessionManager` (`shared/auth/SessionManager.ts`)
- `PASSWORD_CHANGE_ALLOWED_ROUTES` — маршруты доступные при `mustChangePassword`

### 7.5. RBAC на Frontend
`frontend/src/shared/rbac/`:
- `constants/permission-catalog.ts` — каталог разрешений
- `constants/roleMetadata.ts` — метаданные ролей
- `hooks/usePermissions.ts`, `useRole.ts` — хуки для проверки
- `components/RequirePermission.tsx`, `RequireRole.tsx` — компоненты-гарды

### 7.6. Сессия пользователя
`shared/auth/SessionManager.ts` — управление состоянием сессии (JWT в localStorage, refresh, валидация).
`shared/auth/validateUser.ts` — валидация структуры пользователя.

**Файлы:**
- `frontend/src/app/router/routes.ts`
- `frontend/src/app/router/AppRouter.tsx`
- `frontend/src/features/auth/pages/LoginPage.tsx`
- `frontend/src/features/onboarding/pages/OnboardingQuizPage.tsx`
- `frontend/src/shared/auth/SessionManager.ts`
- `frontend/src/shared/rbac/constants/permission-catalog.ts`
- `frontend/src/shared/rbac/hooks/usePermissions.ts`

---

## 8. Аудит и безопасность

### 8.1. Механизм аудита
**Audit DSL** (`backend/src/main/java/ru/ildar/schoolpoint/audit/dsl/Audit.java`) — fluent API:
```java
audit.record()
  .custom(AuditEventType.INVITATION_CREATED, "INVITATION", id, email, ContentDetails.created(...))
  .by(userId, username, displayName, roles)
  .commit();
```

**AuditEventType** (`backend/src/main/java/ru/ildar/schoolpoint/audit/model/AuditEventType.java`) включает:
- `INVITATION_CREATED`, `INVITATION_CREATE_FAILED`
- `INVITATION_ACCEPTED`, `INVITATION_ACCEPT_FAILED`
- `INVITATION_DECLINED`, `INVITATION_DECLINE_FAILED`
- `INVITATION_REVOKED`, `INVITATION_REVOKE_FAILED`
- `USER_SELF_REGISTERED`, `USER_CREATED_BY_ADMIN`, etc.
- `LOGIN_SUCCESS`, `LOGIN_FAILED`, `ACCESS_DENIED`

### 8.2. Логирование операций с пользователями
Все ключевые операции аудируются в сервисах:
- `IdentityService.login()` → `LOGIN_SUCCESS` / `LOGIN_FAILED`
- `IdentityService.createUser()` → `USER_SELF_REGISTERED`
- `InvitationService.createInvitation()` → `INVITATION_CREATED`
- `InvitationService.acceptInvitation()` → `INVITATION_ACCEPTED`
- `MembershipService.createMembership()` → `ORGANIZATION_MEMBERSHIP_CREATED`

### 8.3. Обработка чувствительных данных
- `SensitiveDataMasker` — маскирование email, токенов в аудите
- Пароли — только хеши (BCrypt через `PasswordService`)
- JWT токены — не логируются полностью
- `maskIdentifierForAudit()` в `IdentityService`

### 8.4. Защита API
- JWT валидация на каждом запросе (`JwtAuthenticationProvider`)
- `tokenVersion` инвалидация при смене пароля
- `AccountStatusValidator` — блокировка deleted/blocked/pending
- Rate limiting: `EmailChangeRateLimiter` (для смены email)
- CORS конфигурация (`CorsProperties`, `WebMvcConfig`)

### 8.5. Ограничение повторного использования токенов
- **Invitation token:** уникальный (`uk_invitations_token`), статус `PENDING` → `ACCEPTED`/`DECLINED`/`REVOKED`/`EXPIRED`. После принятия — нельзя использовать снова (проверка `invitation.isValid(clock)`).
- **Password reset token:** одноразовый, сохраняется в `user.passwordResetToken`, удаляется после использования.
- **Email verification token:** аналогично.
- **JWT:** `tokenVersion` инвалидирует все старые токены при смене пароля.

**Файлы:**
- `backend/src/main/java/ru/ildar/schoolpoint/audit/dsl/Audit.java`
- `backend/src/main/java/ru/ildar/schoolpoint/audit/model/AuditEventType.java`
- `backend/src/main/java/ru/ildar/schoolpoint/audit/service/SensitiveDataMasker.java`
- `backend/src/main/java/ru/ildar/schoolpoint/identity/application/service/IdentityService.java` (maskIdentifierForAudit)
- `backend/src/main/java/ru/ildar/schoolpoint/auth/ratelimit/EmailChangeRateLimiter.java`
- `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/Invitation.java` (accept, decline, revoke, isValid)

---

## 9. Таблица совместимости с моделью приглашений

| # | Сценарий | Статус | Детали | Компоненты для расширения |
|---|---|---|---|---|
| 1 | Регистрация только по действительному приглашению | ❌ **НЕТ** | Публичная регистрация студента (`StudentRegistrationService`) работает без приглашения. Приглашения только для Teacher/Parent/Admin. | `StudentRegistrationService` — добавить проверку приглашения; `InvitationType` добавить `STUDENT`; маршрут `/onboarding/invitation/accept` |
| 2 | Типы приглашений `TRIAL` и `REGISTRATION` | ❌ **НЕТ** | Существует только `InvitationType`: TEACHER, PARENT, ADMIN. Нет разделения на Trial/Registration. | `InvitationType` enum; `Invitation` entity (добавить поле `invitationKind: TRIAL/REGISTRATION`); миграция БД |
| 3 | Способы `PERSONAL` и `GROUP` | ❌ **НЕТ** | Нет понятия способа. Каждое приглашение — персональное (email + org). | `InvitationWay` enum (PERSONAL/GROUP); `Invitation` entity (way, maxUsages, currentUsages); atomic counter для GROUP |
| 4 | Назначение целевой роли по приглашению | ✅ **ЕСТЬ** | `InvitationType` → `MembershipRole` маппинг в `InvitationService.mapInvitationTypeToRole()`. Глобальная роль через `InitialRoleResolver`. | Расширить маппинг для новых типов (TRIAL_STUDENT → STUDENT с Trial флагом) |
| 5 | Создание Digital Identity при первом принятии | ✅ **ЧАСТИЧНО** | UserEntity создаётся. StudentProfile — только для STUDENT регистрации. Teacher/Parent профили **НЕ создаются** автоматически. | `InvitationService.acceptInvitation()` — добавить создание профилей для Teacher/Parent; `UserCreationPolicy` для Trial |
| 6 | Сохранение Digital Identity при Trial → Registration | ⚠️ **ПОДДЕРЖИВАЕТСЯ НЕЯВНО** | Если пользователь существует — переиспользуется (проверка email). Профиль сохраняется. НО: нет явного флага Trial, нет миграции статуса. | Добавить `UserEntity.trialStatus` / `UserEntity.trialExpiresAt`; логика перехода в `InvitationService` |
| 7 | Запрет повторного использования Personal Invitation | ✅ **ЕСТЬ** | `Invitation.isValid()` проверяет `status == PENDING` и `!expired`. После accept → status=ACCEPTED. Токен уникален. | Уже работает. Для новой модели — добавить проверку `way == PERSONAL` |
| 8 | Атомарное ограничение использований Group Invitation | ❌ **НЕТ** | Нет счетчика использований. Нет row-level locking для инкремента. | `Invitation.currentUsages`, `maxUsages`; `findByTokenForUpdate` (PESSIMISTIC_WRITE) + инкремент в транзакции |
| 9 | Раздельное управление сроком действия и длительностью Trial | ❌ **НЕТ** | Только `expiresAt` (срок действия приглашения). Нет `trialDuration` / `trialExpiresAt` на пользователе. | `Invitation.trialDurationDays`; `UserEntity.trialExpiresAt`; scheduler для перевода в expired/blocked |
| 10 | Отсутствие авто-связей с классами/курсами/программами | ✅ **ЕСТЬ** | При принятии создаётся только Membership. Класс/курс/программа — не назначаются автоматически. | Уже соответствует. StudentRegistrationService задаёт `classCode` но не связывает с SchoolClassEntity. |
| 11 | Разграничение полномочий SYSTEM_ADMIN / ADMINISTRATOR / TEACHER | ✅ **ЕСТЬ** | `SYSTEM_ADMIN` — все разрешения. `ADMINISTRATOR` — через role_permissions (управление платформой). `TEACHER` — бизнес-разрешения. Организационные роли отдельно (`MembershipRole.ADMIN/TEACHER`). | Уже реализовано. Новые разрешения для управления приглашениями: `INVITATION_CREATE_TRIAL`, `INVITATION_CREATE_GROUP`, etc. |

---

## 10. Выявленные ограничения и технические риски

### 10.1. Критические (блокируют внедрение новой модели)

| Проблема | Описание | Риск | Решение |
|---|---|---|---|
| Публичная регистрация студента без приглашения | `StudentRegistrationController` открыт для всех | Нарушение сценария 1 | Закрыть эндпоинт, требовать валидный токен приглашения типа STUDENT |
| Нет типов TRIAL/REGISTRATION | `InvitationType` только TEACHER/PARENT/ADMIN | Нельзя реализовать сценарий 2 | Расширить enum, добавить поле в entity, миграция |
| Нет способов PERSONAL/GROUP | Отсутствует `InvitationWay` | Нельзя реализовать сценарий 3, 8 | Новое поле, счетчик использований, atomic update |
| Нет разделения expiresAt и trialDuration | Только `expiresAt` на приглашении | Нельзя реализовать сценарий 9 | Добавить `trialDurationDays` в Invitation, `trialExpiresAt` в UserEntity |
| organization_id BIGINT vs UUID | В БД `invitations.organization_id BIGINT`, организации — UUID | Данные некорректны, MembershipService генерирует случайный UUID | Миграция: изменить тип на UUID, добавить FK |
| Teacher/Parent профили не создаются | `acceptInvitation` не создаёт профили | Неполная Digital Identity для учителей/родителей | Создавать профили в `acceptInvitation` или отложенно |

### 10.2. Значительные

| Проблема | Описание | Риск |
|---|---|---|
| Нет явного статуса Trial у пользователя | Нельзя отличить Trial от полной регистрации | Сложно реализовать сценарий 6, 9 |
| Нет аудита для новых типов событий | Нет `INVITATION_TRIAL_STARTED`, `INVITATION_TRIAL_EXPIRED`, `INVITATION_GROUP_USAGE_EXHAUSTED` | Неполный аудит |
| Frontend: нет страницы принятия приглашения | Принимается через redirect на регистрацию | UX разрыв для Trial/Group |
| Нет scheduler для истечения Trial | Trial пользователи не блокируются автоматически | Нарушение сценария 9 |

### 10.3. Технические риски

1. **Race condition в Group Invitation** — без `PESSIMISTIC_WRITE` + атомарного инкремента `currentUsages` возможна перепродажа.
2. **Миграция organization_id BIGINT → UUID** — требует coordination с существующими данными и кодом (`InvitationService` использует Long).
3. **Обратная совместимость** — существующие приглашения TEACHER/PARENT/ADMIN должны продолжать работать.
4. **Транзакционность** — создание User + Profile + Membership + Invitation.accept должно быть атомарным (уже в `@Transactional` на `acceptInvitation`).

---

## 11. Рекомендуемые точки интеграции

### 11.1. Backend

| Компонент | Изменения | Причина |
|---|---|---|
| `InvitationType` (enum) | Добавить `TRIAL_STUDENT`, `REGISTRATION_STUDENT`, `TRIAL_TEACHER`, `REGISTRATION_TEACHER`, `TRIAL_PARENT`, `REGISTRATION_PARENT`, `TRIAL_ADMIN`, `REGISTRATION_ADMIN` | Сценарии 2, 4 |
| `InvitationWay` (новый enum) | `PERSONAL`, `GROUP` | Сценарий 3 |
| `Invitation` (entity) | Добавить: `way`, `maxUsages`, `currentUsages`, `trialDurationDays`, `invitationKind` (TRIAL/REGISTRATION) | Сценарии 2, 3, 8, 9 |
| `InvitationRepository` | Добавить `findByTokenForUpdate` (уже есть), методы для atomic increment | Сценарий 8 |
| `InvitationService` | Расширить `createInvitation`, `acceptInvitation` для новых полей; добавить создание профилей Teacher/Parent; логика Trial→Registration | Основная интеграция |
| `UserEntity` | Добавить `trialExpiresAt`, `trialInvitationId` (FK) | Сценарии 6, 9 |
| `StudentRegistrationController/Service` | **Убрать/закрыть** публичную регистрацию. Перенаправить на `acceptInvitation` с типом STUDENT. | Сценарий 1 |
| `InitialRoleResolver` / `UserCreationContext` | Добавить контексты для Trial/Registration вариантов | Сценарий 4 |
| `UserCreationPolicy` | Добавить `TrialCreationPolicy` (устанавливает trialExpiresAt) | Сценарий 5, 6, 9 |
| `PermissionService` / seed data | Добавить разрешения: `INVITATION_CREATE_TRIAL`, `INVITATION_CREATE_GROUP`, `INVITATION_MANAGE_TRIAL`, `INVITATION_VIEW_ALL` | Сценарий 11 |
| Scheduler | Новый `TrialExpirationScheduler` — проверяет `UserEntity.trialExpiresAt`, блокирует/архивирует | Сценарий 9 |
| AuditEventType | Добавить события для Trial/Group lifecycle | Аудит |

### 11.2. Frontend

| Компонент | Изменения |
|---|---|
| `routes.ts` | Добавить `/onboarding/invitation/:token` (страница принятия), `/onboarding/trial-expired` |
| `onboarding/pages` | Новая `AcceptInvitationPage.tsx` — обработка токена, показ деталей, форма регистрации/логина |
| `onboarding/api` | Методы `getInvitationDetails(token)`, `acceptInvitation(token, payload)` |
| `shared/rbac/constants` | Добавить новые permission codes для управления приглашениями |
| `shared/auth/SessionManager` | Обработка `trialExpiresAt` в токене/сессии (показ баннера об истечении) |

### 11.3. База данных (миграции)

1. `ALTER TABLE invitations ALTER COLUMN organization_id TYPE UUID USING organization_id::uuid` + FK на `organizations(id)`
2. `ALTER TABLE invitations ADD COLUMN way VARCHAR(20) DEFAULT 'PERSONAL'`
3. `ALTER TABLE invitations ADD COLUMN max_usages INT DEFAULT 1`
4. `ALTER TABLE invitations ADD COLUMN current_usages INT DEFAULT 0`
5. `ALTER TABLE invitations ADD COLUMN trial_duration_days INT`
6. `ALTER TABLE invitations ADD COLUMN invitation_kind VARCHAR(20) DEFAULT 'REGISTRATION'`
7. `ALTER TABLE users ADD COLUMN trial_expires_at TIMESTAMP`
8. `ALTER TABLE users ADD COLUMN trial_invitation_id BIGINT REFERENCES invitations(id)`
9. Индексы: `idx_invitations_token_status`, `idx_invitations_way`, `idx_users_trial_expires_at`

---

## 12. Вывод о готовности архитектуры к реализации

### Вердикт: **Архитектура готова к следующему этапу (проектирование), НО требуются предварительные исправления фундаментальных несоответствий.**

### Обоснование:
✅ **Сильные стороны:**
- Чёткое разделение контекстов (identity, onboarding, organization, authorization)
- Работающая система приглашений для Teacher/Parent/Admin (база для расширения)
- Жёсткая транзакционность, аудит, RBAC
- Stateless JWT с `tokenVersion` для инвалидации
- Digital Identity через профили (расширяемо)

❌ **Блокеры для новой модели (должны быть устранены ДО реализации):**
1. **Публичная регистрация студента** — архитектурное противоречие сценарию «только по приглашению». Нужно решение: закрыть эндпоинт или сделать его приватным (только по токену).
2. **Тип organisation_id в invitations** — BIGINT вместо UUID. Данные некорректны, код работает с Long но организации — UUID. Требует миграции БД.
3. **Отсутствие Trial/Registration, Personal/Group** — требует расширения доменной модели (enum, entity, repository, service).

⚠️ **Риски реализации:**
- Race conditions в Group Invitation (нужен PESSIMISTIC_WRITE + atomic counter)
- Миграция существующих данных (invitations, users)
- Обратная совместимость API

### Рекомендуемый порядок следующего этапа:
1. **Техническое проектирование** новой доменной модели (ER-диаграмма, API контракты, миграции)
2. **Исправление organisation_id** (отдельная миграция, может быть в составе этапа)
3. **Закрытие публичной регистрации студента** (breaking change — требует согласования)
4. **Реализация** по слоям: БД → Domain → Application → Controller → Frontend

---

## Приложение: Перечень изученных ключевых файлов

### Backend (Java)
1. `backend/src/main/java/ru/ildar/schoolpoint/identity/application/controller/IdentityController.java`
2. `backend/src/main/java/ru/ildar/schoolpoint/identity/application/service/IdentityService.java`
3. `backend/src/main/java/ru/ildar/schoolpoint/user/service/UserCreator.java`
4. `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserFactory.java`
5. `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserCreationPolicy.java` + имплементации
6. `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserCreationSpec.java`
7. `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserEntity.java`
8. `backend/src/main/java/ru/ildar/schoolpoint/user/entity/UserStatus.java`
9. `backend/src/main/java/ru/ildar/schoolpoint/user/identity/UserIdentityValidator.java`
10. `backend/src/main/java/ru/ildar/schoolpoint/user/identity/InitialRoleResolver.java`
11. `backend/src/main/java/ru/ildar/schoolpoint/user/identity/UserCreationContext.java`
12. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/InvitationService.java`
13. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/StudentRegistrationService.java`
14. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/Invitation.java`
15. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/InvitationType.java`
16. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/InvitationStatus.java`
17. `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/repository/InvitationRepository.java`
15. `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/StudentProfileEntity.java`
16. `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/TeacherProfileEntity.java`
17. `backend/src/main/java/ru/ildar/schoolpoint/profile/entity/ParentProfileEntity.java`
18. `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/RoleCode.java`
19. `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/entity/RoleEntity.java`
20. `backend/src/main/java/ru/ildar/schoolpoint/authorization/permission/service/PermissionService.java`
21. `backend/src/main/java/ru/ildar/schoolpoint/authorization/permission/service/WorkspacePermissionResolver.java`
22. `backend/src/main/java/ru/ildar/schoolpoint/organization/domain/model/MembershipRole.java`
23. `backend/src/main/java/ru/ildar/schoolpoint/organization/application/service/MembershipService.java`
24. `backend/src/main/java/ru/ildar/schoolpoint/auth/security/JwtAuthenticationProvider.java`
25. `backend/src/main/java/ru/ildar/schoolpoint/config/JwtService.java`
26. `backend/src/main/java/ru/ildar/schoolpoint/auth/model/CurrentUser.java`
27. `backend/src/main/java/ru/ildar/schoolpoint/audit/model/AuditEventType.java`
28. `backend/src/main/java/ru/ildar/schoolpoint/audit/dsl/Audit.java`
29. `backend/src/main/resources/db/migration/V1__create_security_schema.sql`
30. `backend/src/main/resources/db/migration/V3__create_organizations_profiles.sql`
31. `backend/src/main/resources/db/migration/V10__create_onboarding_delegation_auth_audit.sql`

### Frontend (TypeScript/React)
1. `frontend/src/app/router/routes.ts`
2. `frontend/src/app/router/AppRouter.tsx`
3. `frontend/src/features/auth/pages/LoginPage.tsx`
4. `frontend/src/features/onboarding/pages/OnboardingQuizPage.tsx`
5. `frontend/src/features/onboarding/api/onboarding-api.ts`
6. `frontend/src/shared/auth/SessionManager.ts`
7. `frontend/src/shared/auth/validateUser.ts`
8. `frontend/src/shared/rbac/constants/permission-catalog.ts`
9. `frontend/src/shared/rbac/hooks/usePermissions.ts`
10. `frontend/src/shared/rbac/components/RequirePermission.tsx`

---

## Подтверждение отсутствия изменений исходного кода

**Подтверждаю:** В ходе аудита **никакие изменения** во исходном коде проекта **не производились**. Аудит проводился исключительно путём чтения и анализа существующих файлов.

---

*Конец отчёта*
