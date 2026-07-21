# Architectural Audit Report
## Critical Inconsistencies Found

**Date**: 2026-06-03
**Scope**: Profile models, RBAC migration, test compilation issues

---

## Executive Summary

The audit revealed **one critical dual-model issue** and **one compilation-breaking issue** that must be resolved before proceeding with new features.

---

## Critical Issue #1: Dual Role Model (ENUM vs ENTITY)

### Status: ❌ CRITICAL - Incomplete RBAC Migration

### Problem
The project simultaneously contains:
- **Legacy**: `Role` enum in `ru.ildar.schoolpoint.user.entity.Role`
- **New**: `RoleEntity` in `ru.ildar.schoolpoint.authorization.entity.RoleEntity`

### Database State
- Migration V91 created `roles` table (RBAC-compliant)
- Migration V91 created `user_roles` join table
- Legacy `users.role` column should have been dropped

### Code Usage Analysis

**Enum Role usage (15+ files):**
- `ProfileController.java`: `currentUser.role().equals(Role.STUDENT)`
- `GradeAuthorizationPolicy.java`: `user.role() == Role.STUDENT`
- `GradeAuthorizationService.java`: `user.role() == Role.TEACHER`
- `InvitationController.java`: `currentUser.role().name()`
- `CourseService.java`, `GradeSpecification.java`, `JwtAuthenticationProvider.java`, etc.

**RoleEntity usage (4 files):**
- `AuthorizationService.java`: Uses `RoleEntity` and `UserRoleEntity`
- `UserEntity.java`: Has `hasRole(String roleCode)` method
- `TestUserFactory.java`, `UserTestBuilder.java`: Test utilities

### Impact
- **Data inconsistency risk**: Enum values may desync from `roles` table
- **Authorization bypass risk**: Different parts of system use different role sources
- **Migration incomplete**: Code still references enum-based logic

### Required Action
1. Remove `Role` enum entirely
2. Replace all `currentUser.role()` calls with `user.hasRole("ROLE_CODE")` or `AuthorizationService.hasRole()`
3. Verify `users.role` column was dropped in migration V91
4. Update all controllers/policies to use `AuthorizationService` for role checks

---

## Critical Issue #2: Test Compilation Failure

### Status: ❌ CRITICAL - Tests Won't Compile

### Problem
Tests call `profile.setUser(student)` on `StudentProfileEntity`, but this method does not exist.

### Affected Files
- `GradeDtoLeakageIntegrationTest.java:88`: `profile.setUser(student);`
- `GradeVisibilityIntegrationTest.java:89,93,393,448`: `profile1.setUser(student1);`
- `ProfileProvisioningService.java:91,117,143`: `profile.setUser(user);`

### Entity Analysis
`StudentProfileEntity` has:
- Protected no-arg constructor
- Package-private constructor with `UserEntity` parameter
- NO public `setUser()` method
- Field `user` is `@OneToOne` with `@MapsId`

### Root Cause
The entity uses `@MapsId` pattern where `user` relationship is set in constructor only. Tests incorrectly assume a public setter exists.

### Required Action
1. Remove all `profile.setUser(...)` calls from tests
2. Use proper entity construction via package-private constructors
3. Or add a package-private `setUser()` method if needed for test setup
4. `ProfileProvisioningService` should use proper factory methods instead of direct instantiation

---

## Non-Issues (Clarified)

### Profile Models: ✅ NO DUAL MODEL
- Only `StudentProfileEntity` exists (no `StudentProfile` class)
- Only `ParentProfileEntity` exists (no `ParentProfile` class)
- Repositories correctly type with Entity classes
- No compilation risk from profile model duplication

### DTO Documentation: ⚠️ MINOR
- DTO comments mention `studentId contains users.id NOT student_profile.id`
- After `@MapsId`, these are the same identifier
- Documentation is technically correct but could be clearer
- **Action**: Update DTO comments to clarify identity equivalence

---

## Recommended Fix Priority

### P0 (Blocker - Must Fix Before Any New Features)
1. Fix test compilation: Remove/setter for `setUser()` calls
2. Complete RBAC migration: Remove `Role` enum, update all role checks

### P1 (High Priority)
3. Update `ProfileController` to use `AuthorizationService.hasRole()`
4. Update `GradeAuthorizationPolicy` to use `AuthorizationService.hasRole()`
5. Update `GradeAuthorizationService` to use `AuthorizationService.hasRole()`

### P2 (Medium Priority)
6. Clarify DTO documentation regarding ID equivalence
7. Audit all `@PreAuthorize` annotations for consistency with new RBAC

---

## Files Requiring Immediate Changes

### Test Files (Compilation Fix)
- `src/test/java/ru/ildar/schoolpoint/security/regression/GradeDtoLeakageIntegrationTest.java`
- `src/test/java/ru/ildar/schoolpoint/security/regression/GradeVisibilityIntegrationTest.java`

### Service Files (Compilation Fix)
- `src/main/java/ru/ildar/schoolpoint/user/service/ProfileProvisioningService.java`

### Controller Files (RBAC Migration)
- `src/main/java/ru/ildar/schoolpoint/profile/controller/ProfileController.java`
- `src/main/java/ru/ildar/schoolpoint/onboarding/application/controller/InvitationController.java`

### Policy Files (RBAC Migration)
- `src/main/java/ru/ildar/schoolpoint/grade/policy/GradeAuthorizationPolicy.java`
- `src/main/java/ru/ildar/schoolpoint/grade/service/GradeAuthorizationService.java`

### Entity to Remove
- `src/main/java/ru/ildar/schoolpoint/user/entity/Role.java`

---

## Conclusion

The project is in a **partially migrated state** with RBAC. The profile models are consistent (Entity-only), but the role system has a dangerous dual-model (enum + entity) that must be resolved. Additionally, tests have compilation errors due to incorrect assumptions about entity mutability.

**Do not proceed with new features until P0 issues are resolved.**
