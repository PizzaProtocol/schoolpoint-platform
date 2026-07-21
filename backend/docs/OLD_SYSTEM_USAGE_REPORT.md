# OLD SYSTEM USAGE REPORT — RBAC Foundation Block 1

## Context

SchoolPoint has two parallel role management systems:

### Old System (`authorization` module)

| Component | Path |
|-----------|------|
| RoleEntity | `authorization.entity.RoleEntity` |
| UserRoleEntity | `authorization.entity.UserRoleEntity` |
| RoleRepository | `authorization.repository.RoleRepository` |
| UserRoleRepository | `authorization.repository.UserRoleRepository` |
| AuthorizationService | `authorization.service.AuthorizationService` |
| Database table | `roles` (V91) |
| Database table | `user_roles` (V91) |

### New System (`role` module)

| Component | Path |
|-----------|------|
| Role enum | `role.domain.Role` |
| UserRole entity | `role.domain.UserRole` |
| RoleAssignmentRepository | `role.repository.RoleAssignmentRepository` |
| RoleService | `role.service.RoleService` |
| Database table | `user_role_assignments` (V107) |

---

## Where the Old System Is Used

### Production code — JWT / Authentication (CRITICAL)

| File | Usage |
|------|-------|
| `auth/security/RoleAuthorityConverter.java:62` | `user.getRoles()` → converts old system roles to Spring Security authorities |
| `auth/service/UserDetailsServiceImpl.java:71` | `user.getRoles()` → loads roles for Spring Security authentication |
| `identity/application/service/IdentityService.java:89,107,114,334` | `user.getRoles()` → JWT token generation, role validation |

### Production code — Business Logic

| File | Usage |
|------|-------|
| `bootstrap/AdminBootstrapService.java` | `RoleEntity` used to assign admin roles during bootstrap |
| `setup/service/SetupService.java` | `RoleEntity` for system setup |
| `user/entity/UserLifecycleService.java:182` | `actor.getRoles()` for audit metadata |
| `user/service/UserService.java:29` | `user.getRoles()` for user profile response |
| `bootstrap/AdminDiagnosticController.java:55,58` | `admin.getRoles()` for diagnostics |

### Test code

| File | Usage |
|------|-------|
| `user/entity/UserTestBuilder.java` | Creates `RoleEntity` via reflection + `UserRoleEntity` |
| `support/TestUserFactory.java` | Fetches `RoleEntity` from repository |
| `bootstrap/AdminBootstrapEmptyDatabaseIT.java:169` | `admin.getRoles()` |
| `bootstrap/AdminBootstrapIntegrationTest.java:482,694` | `admin.getRoles()`, `user.getRoles().clear()` |
| `user/repository/UserRepositoryTest.java:73,76,108,111` | `user.getRoles()` |
| `user/controller/UserSettingsControllerIntegrationTest.java` | Imports `RoleEntity` |
| `preference/UserPreferenceOnRegistrationIntegrationTest.java` | Imports `RoleEntity` |
| `preference/UserPreferenceControllerIntegrationTest.java` | Imports `RoleEntity` |

---

## Where the New System Is Used

| File | Usage |
|------|-------|
| `role/domain/UserRole.java` | Entity definition |
| `role/domain/Role.java` | Enum definition |
| `role/service/RoleService.java` | assignRole / revokeRole / getUserRoles |
| `role/repository/RoleAssignmentRepository.java` | Repository |
| `user/entity/UserEntity.java:150-157` | `Set<UserRole> roleAssignments` collection (UNUSED by any consumer) |
| `user/entity/UserEntity.java:234-252` | `assignRole(Role, ...)`, `revokeRole(Role)`, `hasRole(Role)` (UNUSED by any consumer) |
| `test/role/service/RoleServiceTest.java` | 15 unit tests |

**Production consumers of `user.getRoleAssignments()`: NONE**

---

## Points of Intersection

1. **`UserEntity` hosts BOTH systems**: `roles` (old) and `roleAssignments` (new) collections coexist in the same entity.
2. **No data sharing**: The two systems have separate database tables, separate entities, and separate repositories.
3. **No synchronization**: Roles assigned via the old system are invisible to the new system and vice versa.
4. **No validation**: A user could have conflicting roles (e.g., `TEACHER` in one system, `STUDENT` in the other).

---

## Conclusion

The **old system is the current production source of truth** for user roles. The **new system is standalone** with zero production consumers beyond `RoleService` itself.

A migration plan is required to transition from old → new before Block 2 (JWT Role Integration).
