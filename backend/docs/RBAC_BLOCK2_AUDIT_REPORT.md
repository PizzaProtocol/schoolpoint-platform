# RBAC Block 2 — Deep Architecture Audit

## Section 1: RBAC Data Flow

### Actual data flow for `GET /api/v1/users/me`

```
Request
  → JwtAuthenticationFilter
    → JwtAuthenticationProvider.authenticate()
      → JwtService.extractClaims()          // JWT parsing, no role extraction
      → userRepository.findByIdWithRbac()   // SQL #1 (EntityGraph: roles.role.permissions.permission)
      → roleAuthorityConverter.toAuthorities(user)  // in-memory: roles + permissions → authorities
      → JwtAuthenticationToken(currentUser, jwt, authorities)  // stored in SecurityContext
  → UserController.getCurrentUser()
    → UserService.getCurrentUserById()
      → userRepository.findNonDeletedById()  // SQL #2
      → UserRoleQueryService.getRoleCodes()
        → userRepository.findById()          // SQL #3
        → userRoleRepository.findByUser()    // SQL #4
```

### Where roles actually come from

**`CurrentUserService.getCurrentUserRoles()`** reads from **SecurityContext authorities** (populated by `JwtAuthenticationProvider` → `RoleAuthorityConverter.toAuthorities()`).

**`AuthorizationFacade.hasRole()`** reads from **DB via `UserRoleQueryService.getRoleCodes()`**.

**`UserService.getCurrentUserById()`** → `CurrentUserResponse.roles` reads from **DB via `UserRoleQueryService.getRoleCodes()`**.

### JWT role claim analysis

```java
// JwtService.generateAccessToken() — WRITES primaryRole to JWT
.claim(JwtClaimNames.ROLE, role)     // primaryRole = roles.get(0)

// JwtClaims.fromClaims() — DOES NOT READ role claim
return new JwtClaims(
    parseUserIdSubject(claims.getSubject()),   // only userId
    parseTokenVersion(claims),                 // only tokenVersion
    claims.getExpiration(),
    claims.getIssuedAt()
);
```

### Finding F1-CRITICAL: Role claim is dead code in JWT

**Problem**: `JwtService.generateAccessToken()` writes the first role (`roles.get(0)`) into JWT claim `"role"`, but `JwtClaims.fromClaims()` never reads it. The `JwtClaimNames.ROLE` constant exists, is written to tokens, but unused anywhere on read path. This violates the architecture rule "roles must NOT be stored inside JWT" — they ARE stored (dead data in token payload).

**Risk**: Token size bloat. Architectural confusion. A future developer might start reading roles from JWT claims instead of DB.

**Scenario**: Developer adds `claims.getRole()` to `JwtClaims` and uses it in `CurrentUserService`, creating a second source of truth.

**Recommendation**: Remove the `JwtClaimNames.ROLE` claim from `generateAccessToken()` and remove `JwtClaimNames.ROLE` constant. Role in JWT is unused dead code.

**Fix**:
```java
// JwtService.java — remove line 148
// .claim(JwtClaimNames.ROLE, role)  // DELETE
```

Also remove `public static final String ROLE = "role"` from `JwtClaimNames.java` and the unused `role` parameter from `buildAccessToken()`.

---

## Section 2: Single Source of Truth

### Sources found

| Source | Type | Status |
|--------|------|--------|
| `user_roles` table | DB | ✅ Primary |
| SecurityContext authorities | Runtime cache | ✅ Derived from DB per-request |
| JWT `"role"` claim | Token claim | ❌ Dead data (unused) |

### Finding F2-MEDIUM: SecurityContext authorities are a cached copy

Roles in SecurityContext authorities are populated at authentication time. If a role is revoked in `user_roles` between requests, the SecurityContext for the current request still has the old authorities. This is by design (per-request snapshot), but carries the TOCTOU risk documented in Section 3.

---

## Section 3: Security Audit

### Finding F3-CRITICAL: TOCTOU between DB roles and SecurityContext

**Problem**: `CurrentUserService.getCurrentUserRoles()` reads from SecurityContext (populated when JWT was validated). If an admin revokes a user's role, the user's current JWT remains valid. The user continues to see old roles via `getCurrentUserRoles()` until the JWT expires.

**Scenario**:
1. User has `SYSTEM_ADMIN` role
2. Admin revokes `SYSTEM_ADMIN` from user
3. User's current JWT is still valid (7 days default)
4. User calls an endpoint that checks `currentUserHasRole("SYSTEM_ADMIN")` → returns `true` (stale SecurityContext)
5. User continues performing admin actions for up to 7 days

**Risk**: Privilege escalation after role revocation. Token validity window is 7 days (default JWT expiration).

**Recommendation**: 
1. Reduce JWT expiration to 15-30 minutes for sensitive roles
2. OR add a role-version counter in the JWT (similar to `tokenVersion`) that increments on role change
3. OR make `CurrentUserService.getCurrentUserRoles()` query the DB when authorities are needed for authorization decisions (not just display)

**Note**: This is the same TOCTOU pattern already addressed for password changes via `tokenVersion`. The same mechanism should be extended to role changes.

### Finding F4-MEDIUM: No escalation protection in RoleManagementService

`RoleManagementService.assignRole()` accepts any role code via `RoleRepository.findByCode()`. There is no check that the caller has permission to assign `SYSTEM_ADMIN` vs `STUDENT`. Any authenticated service with access to `RoleManagementService` can assign any role.

**Risk**: Unintended privilege escalation from internal services.

**Recommendation**: Add a role hierarchy or guard in `RoleManagementService` once permission system exists (Block 3).

### Finding F5-LOW: AuthorizationFacade doesn't normalize role codes

```java
public boolean hasRole(Long userId, String roleCode) {
    Set<String> roles = userRoleQueryService.getRoleCodes(userId);
    return roles.contains(roleCode);  // case-sensitive!
}
```

`RoleEntity` normalizes codes to uppercase in constructor. But `hasRole("system_admin")` would silently fail because no normalization is applied to the input parameter.

**Fix**:
```java
public boolean hasRole(Long userId, String roleCode) {
    if (roleCode == null || roleCode.isBlank()) return false;
    Set<String> roles = userRoleQueryService.getRoleCodes(userId);
    return roles.contains(roleCode.toUpperCase(Locale.ROOT));
}
```

---

## Section 4: CurrentUserService Audit

### Finding F6-MEDIUM: getCurrentUserRoles() returns stale data

As documented in F3, roles come from SecurityContext (per-request snapshot). For display purposes this is acceptable. For authorization decisions it is a TOCTOU risk.

The service correctly handles `null` auth and unauthenticated states.

### Finding F7-LOW: getCurrentUserId() returns `null` for unauthenticated

This is correct behavior — the calling code must check for `null`. No issue.

---

## Section 5: AuthorizationFacade Audit

### Finding F8-LOW: hasRole/hasAnyRole/hasAllRoles call DB on every invocation

Every call to `AuthorizationFacade` methods triggers:
1. `userRepository.findById()` — SELECT
2. `userRoleRepository.findByUser()` — SELECT

For multiple checks within the same request (e.g., `hasRole("A") || hasRole("B")`), this duplicates queries.

**Fix**: Add a `getRoleCodes()` overload that caches within the request scope, or combine queries.

### Finding F9-LOW: No role code normalization in AuthorizationFacade

See F5. `hasRole("system_admin")` silently fails.

---

## Section 6: Performance Audit

### Finding F10-HIGH: 4 SQL queries for `GET /api/v1/users/me`

Current flow for a single request:

```
JwtAuthenticationProvider:
  SQL #1: findByIdWithRbac     — SELECT with EntityGraph(roles.role.permissions.permission)

UserService.getCurrentUserById():
  SQL #2: findNonDeletedById   — SELECT u FROM UserEntity WHERE id = :id AND status <> DELETED

UserRoleQueryService.getRoleCodes():
  SQL #3: findById             — SELECT u FROM UserEntity WHERE id = :id
  SQL #4: findByUser           — SELECT ... FROM user_roles WHERE user_id = :id
```

**Total: 4 SELECT queries for a single GET /me**. Users #1 and #3 load the same user entity twice.

**Recommendation**: Eliminate duplicate user loads. `UserService.getCurrentUserById()` should reuse the already-loaded user or combine into one query.

**Fix option A**: Pass the `UserEntity` from the authentication context to the controller (already available as `CurrentUser.userId()` → not the entity, but the ID). Instead, add a method to `UserRepository` that fetches user + roles in one query:

```java
@Query("SELECT u FROM UserEntity u LEFT JOIN FETCH u.roles ur LEFT JOIN FETCH ur.role r WHERE u.id = :id")
Optional<UserEntity> findByIdWithRoleCodes(@Param("id") Long id);
```

Then `UserRoleQueryService.getRoleCodes()` can use this single query instead of two.

**Fix option B**: Avoid loading user entity entirely in `UserRoleQueryService`. Use a direct JPQL:

```java
@Query("SELECT r.code FROM UserRoleEntity ur JOIN ur.role r WHERE ur.user.id = :userId")
Set<String> findRoleCodesByUserId(@Param("userId") Long userId);
```

This eliminates both SQL #2 and #3 — just one query.

### Finding F11-MEDIUM: Deep EntityGraph loads unnecessary data

`findByIdWithRbac()` loads `roles.role.permissions.permission` — the full permission graph — even when only role codes are needed. For `GET /me`, this loads:
- User
- All UserRoleEntity rows
- Each RoleEntity (including description, name)
- Each RolePermissionEntity
- Each PermissionEntity

Most of this data is discarded by `RoleAuthorityConverter` which only extracts role codes.

**Fix**: Create a lighter query for JWT authentication that only loads roles (no permissions), and only use the deep graph when permission checking is needed.

---

## Section 7: DTO Audit

### Finding F12-MEDIUM: HashSet produces non-deterministic role order

```java
public record CurrentUserResponse(
    ...
    Set<String> roles    // HashSet → order not guaranteed
)
```

API response varies between requests:
```json
{"roles": ["SYSTEM_ADMIN", "ADMINISTRATOR"]}
```
vs
```json
{"roles": ["ADMINISTRATOR", "SYSTEM_ADMIN"]}
```

For frontend comparison and testing, this is problematic.

**Fix**: Use `LinkedHashSet` or sort:
```java
import java.util.TreeSet;
...
new TreeSet<>(userRoleQueryService.getRoleCodes(userId))
```

Or for minimal change in `UserRoleQueryService`:
```java
return userRoleRepository.findByUser(user).stream()
    .map(ur -> ur.getRole().getCode())
    .collect(Collectors.toCollection(TreeSet::new));
```

---

## Section 8: @RequireRole Audit

### Finding F13-MEDIUM: Undefined semantics — OR vs AND

```java
@RequireRole({"SYSTEM_ADMIN", "ADMINISTRATOR"})
```

Is this OR (any of) or AND (all of)? Not documented, not implemented. The annotation has no aspect, no default logic.

**Risk**: When implemented, different developers may implement different semantics.

**Fix**: Document explicitly:
```java
/**
 * @param value Role codes. Semantics: OR (user needs at least one).
 *              For AND logic, use multiple annotations or a separate annotation.
 */
```

---

## Section 9: Future Permission System Audit

### Finding F14-LOW: AuthorizationFacade needs extension for permissions

Current design:
```java
AuthorizationFacade.hasRole(userId, roleCode)
```

Future need:
```java
AuthorizationFacade.hasPermission(userId, permissionCode)
```

The Permission System will need to:
1. Find all roles for a user
2. Find all permissions for those roles
3. Check if the required permission is in the set

The current `UserRoleQueryService.getRoleCodes()` returns role codes as strings. The permission system will need either:
- A new method that returns permissions for a user
- Or a permission check that loads roles → permissions → check

**Recommendation**: Add `UserRoleRepository.findPermissionCodesByUserId(Long userId)` returning `Set<String>` once the Permission module exists. `AuthorizationFacade` can then add:
```java
boolean hasPermission(Long userId, String permissionCode);
```

No existing service needs to be rewritten — only extended.

### Finding F15-LOW: RoleAuthorityConverter already supports permissions

`RoleAuthorityConverter.toAuthorities()` already converts permissions to authorities. When permissions are implemented, they will automatically appear in Spring Security authorities. The `SuperAdminAuthorityProvider` already injects all permissions for SUPER_ADMIN users.

---

## Section 10: Production Readiness

### Scoring

| Aspect | Score | Rationale |
|--------|-------|-----------|
| Architecture | 7/10 | Clean single source of truth, but JWT role claim is dead code, 4 SQL queries per request |
| Security | 6/10 | TOCTOU on role revocation (7-day window), no escalation guard for assignRole |
| Maintainability | 8/10 | Well-structured authorization package, clear separation of concerns |
| Scalability | 6/10 | 4 SQL queries per GET /me, EntityGraph loads unnecessary permission data |
| Extensibility | 8/10 | AuthorizationFacade ready for permission extension, @RequireRole placeholder exists |

### Overall Production Readiness: 7/10

---

## Summary of Findings

### CRITICAL (fix before production)

| ID | Finding | File |
|----|---------|------|
| F1 | `JwtClaimNames.ROLE` is written to JWT but never read — dead code that violates "no roles in JWT" rule | `JwtService.java:148`, `JwtClaimNames.java:11` |
| F3 | TOCTOU: role revocation doesn't invalidate current JWTs, 7-day window for privilege escalation | `JwtAuthenticationProvider.java`, `CurrentUserService.java` |

### HIGH (fix before Block 3)

| ID | Finding | File |
|----|---------|------|
| F10 | 4 SQL queries for `GET /me` — duplicate user loads, unnecessary permission graph load | `UserService.java`, `UserRoleQueryService.java` |

### MEDIUM

| ID | Finding | File |
|----|---------|------|
| F2 | SecurityContext authorities are a cached copy — documented risk | `CurrentUserService.java` |
| F4 | No escalation protection in RoleManagementService | `RoleManagementService.java` |
| F6 | `getCurrentUserRoles()` returns stale data for authorization decisions | `CurrentUserService.java` |
| F11 | Deep EntityGraph loads unnecessary data for auth flow | `UserRepository.java:91` |
| F12 | HashSet produces non-deterministic role order in API response | `CurrentUserResponse.java` |
| F13 | `@RequireRole` semantics (OR vs AND) undefined | `RequireRole.java` |

### LOW

| ID | Finding | File |
|----|---------|------|
| F5 | `AuthorizationFacade.hasRole()` doesn't normalize input | `AuthorizationFacade.java` |
| F8 | No request-scope caching for role queries | `AuthorizationFacade.java` |
| F9 | No role code normalization in AuthorizationFacade | `AuthorizationFacade.java` |

---

## Verdict

**APPROVED WITH CHANGES**

### Can we proceed to Frontend RBAC and Block 3 (System Admin Dashboard)?

**Yes, with conditions:**

1. **CRITICAL F1**: Remove dead `JwtClaimNames.ROLE` from JWT generation — trivial one-line fix, 2 minutes
2. **CRITICAL F3**: TOCTOU is an accepted risk for now (same pattern as password tokenVersion). Document in ADR. Plan for role-version counter in Block 3
3. **HIGH F10**: Optimize to 1-2 SQL queries before Block 3 — the performance impact grows with user base

**Block 3 can start immediately after F1 + F10 are resolved.** F3 (TOCTOU) should be addressed in Block 3 as part of Security Center implementation by extending the `tokenVersion` mechanism to cover role changes.
