# ADR-RBAC-001: Single Role Management System

## Status

Accepted (revised)

## Context

SchoolPoint had two parallel role management systems after RBAC Foundation Block 1:

1. **`authorization.*` module** (existing, production): `RoleEntity`, `UserRoleEntity`, `roles` table, `user_roles` table. Integrated with JWT, Spring Security, bootstrap, diagnostics, and all production flows.
2. **`role.*` module** (new, experimental): `Role` enum, `UserRole` entity, `user_role_assignments` table. Used only by `RoleService` and its tests. Zero production consumers.

Two systems created:
- Data duplication risk (two tables storing role assignments)
- Authorization confusion (user roles split across two separate tables)
- Future migration cost (permissions, audit, security centers would need to work with both)
- Ambiguous aggregate root (UserEntity had two role collections)

## Decision

**The `authorization.*` module is the single source of truth for user role management.**

The `role.*` module is removed entirely. All features from the new module (assignment reason, assigned by) are migrated into the existing `authorization.*` entities.

### What Changed

#### Authorization Module (Extended)

**`UserRoleEntity`** gained:
- `assignmentReason` (String, NOT NULL) — business justification for role assignment
- `assignedBy` (Long, nullable, FK → users) — who assigned the role

**`UserRoleRepository`** gained:
- `findByUser(UserEntity)` — list roles for a user

**New service**: `RoleManagementService` — provides `assignRole`, `revokeRole`, `getUserRoles` with:
- Role code lookup via `RoleRepository.findByCode()`
- Duplicate detection via `UNIQUE(user_id, role_id)`
- Race condition handling via `DataIntegrityViolationException`
- Null/blank validation on role code and assignment reason
- Creator existence validation

**Migration V108**:
- Added `assignment_reason VARCHAR(500) NOT NULL` to `user_roles`
- Added `assigned_by BIGINT REFERENCES users(id) ON DELETE SET NULL` to `user_roles`
- Backfilled existing records with "Legacy assignment"
- Added new role codes: `ADMINISTRATOR`, `CONTENT_MANAGER`, `SYSTEM_ADMIN`
- Dropped `user_role_assignments` table (V107 artifact)

#### Removed

- `role.domain.Role` enum
- `role.domain.UserRole` entity
- `role.repository.RoleAssignmentRepository`
- `role.service.RoleService`
- `user_role_assignments` table (via V108)

#### Retained

- `UserEntity.assignRole(RoleEntity)` and `UserEntity.revokeRole(RoleEntity)` — UserEntity remains aggregate root for the authorization role system
- `UserEntity.getRoles()` — used by JWT, Spring Security, diagnostics
- `authorization.*` — single source of truth

### Rationale

1. **Production integration**: The authorization module was already deeply integrated with JWT, Spring Security, bootstrap, and user services.
2. **Zero migration cost for JWT/auth**: No changes needed to authentication flow.
3. **Complete feature parity**: All new module features (assignment reason, audit metadata, duplicate protection) added to existing entities.
4. **Future-proof**: Permission system naturally extends `RoleEntity` → `RolePermissionEntity` → `PermissionEntity`.

## Technical Debt Register

### TD-001: assignedBy хранится как Long

**Severity**: Low

`UserRoleEntity.assignedBy` хранится как `Long` (ID пользователя). В будущем можно преобразовать в `@ManyToOne(fetch = FetchType.LAZY) private UserEntity assignedBy` для прямого JPA-доступа.

### TD-002: Физическое удаление ролей

**Severity**: Medium

`RoleManagementService.revokeRole()` выполняет `DELETE`. Для Audit Center / Security Center потребуется soft-delete: `active BOOLEAN`, `revoked_at TIMESTAMP`, `revoked_by BIGINT`.

### TD-003: Role codes as Strings

**Severity**: Low

Роли идентифицируются строковым кодом через `RoleEntity.code`. Это гибче enum (можно добавлять через UI), но требует консистентности кодов.

### TD-004: assignedAt дублирует createdAt

**Severity**: Low

`UserRoleEntity` имеет поле `assignedAt` (Instant, `@CreationTimestamp`), которое дублирует `createdAt` (LocalDateTime, `@PrePersist` из `BaseEntity`). Оба устанавливаются при persist в один момент времени. Разница типов (Instant vs LocalDateTime) не оправдывает дублирование.

**Рекомендация**: При следующем рефакторинге удалить `assignedAt` и использовать `createdAt` из `BaseEntity`. Поле сохранено сейчас для обратной совместимости со схемой БД и существующими запросами.

### TD-005: Устаревший конструктор UserRoleEntity(UserEntity, RoleEntity)

**Severity**: Low

Двухаргументный конструктор помечен `@Deprecated`. Используется только в `UserEntity.assignRole(RoleEntity)`. При следующем рефакторинге удалить конструктор и обновить вызов на полный 4-аргументный.

### TD-006: Защита системных ролей

**Severity**: Medium

Роли `SYSTEM_ADMIN`, `ADMINISTRATOR`, `CONTENT_MANAGER` не имеют защиты от удаления или изменения через будущий Role Management UI. Перед внедрением UI необходимо ввести `boolean systemRole` в `RoleEntity` для блокировки модификации системных ролей.
