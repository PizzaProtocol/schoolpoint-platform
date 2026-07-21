# Administrator Repository Methods Audit Report

## Executive Summary

This report audits all usages of ambiguous repository methods for administrator counting and existence checks. The goal is to eliminate ambiguity and establish a single source of truth for administrator integrity operations.

## Current Ambiguous Methods

The following methods in `UserRepository` can return different values depending on whether deleted users are included:

1. `existsByRole(Role role)` - includes DELETED users
2. `countByRole(Role role)` - includes DELETED users
3. `existsByRoleAndStatusNot(Role role, UserStatus status)` - excludes specified status
4. `countByRoleAndStatusNot(Role role, UserStatus status)` - excludes specified status

## Audit Findings

### Usage 1: AdminBootstrapInitializer.java:47

**Location**: `ru.ildar.schoolpoint.auth.service.AdminBootstrapInitializer`

**Code**:
```java
boolean adminExists = userRepository.existsByRole(Role.ADMIN);
```

**Business Purpose**: Bootstrap initializer checks if any admin exists on application startup. If no admin exists, it creates a default admin account.

**Current Implementation**: Uses `existsByRole(Role.ADMIN)` which includes DELETED users.

**Correctness**: **INCORRECT** - If a deleted admin exists, the bootstrap will not create a new admin, leaving the system with no active administrators.

**Impact on Admin Invariant**: **HIGH RISK** - Can violate the invariant "system must have at least one non-deleted administrator".

**Required Fix**: Use `existsActiveAdministrator()` to check only for non-deleted admins.

---

### Usage 2: SetupService.java:29

**Location**: `ru.ildar.schoolpoint.setup.service.SetupService`

**Code**:
```java
boolean initialized = userRepository.existsByRole(Role.ADMIN);
```

**Business Purpose**: Returns setup status - whether the system has been initialized with an admin.

**Current Implementation**: Uses `existsByRole(Role.ADMIN)` which includes DELETED users.

**Correctness**: **INCORRECT** - If a deleted admin exists, the system will report as initialized even though no active admin exists.

**Impact on Admin Invariant**: **HIGH RISK** - Can prevent re-initialization when system has no active admin.

**Required Fix**: Use `existsActiveAdministrator()` to check only for non-deleted admins.

---

### Usage 3: SetupService.java:35

**Location**: `ru.ildar.schoolpoint.setup.service.SetupService`

**Code**:
```java
if (userRepository.existsByRole(Role.ADMIN)) {
    throw new SetupAlreadyCompletedException("Initial admin already exists");
}
```

**Business Purpose**: Validates that initial admin creation is only allowed if no admin exists.

**Current Implementation**: Uses `existsByRole(Role.ADMIN)` which includes DELETED users.

**Correctness**: **INCORRECT** - If a deleted admin exists, the system will prevent creating a new admin, leaving the system with no active administrators.

**Impact on Admin Invariant**: **HIGH RISK** - Can violate the invariant "system must have at least one non-deleted administrator".

**Required Fix**: Use `existsActiveAdministrator()` to check only for non-deleted admins.

---

### Usage 4: UserLifecycleService.java:96

**Location**: `ru.ildar.schoolpoint.user.entity.UserLifecycleService`

**Code**:
```java
long adminCount = userRepository.countByRoleAndStatusNot(Role.ADMIN, UserStatus.DELETED);
```

**Business Purpose**: Validates that deletion of an admin is allowed by checking if it's the last admin.

**Current Implementation**: Uses `countByRoleAndStatusNot(Role.ADMIN, DELETED)` which correctly excludes DELETED users.

**Correctness**: **CORRECT** - This method properly excludes deleted users.

**Impact on Admin Invariant**: **NO RISK** - Already implements correct logic.

**Required Fix**: Replace with `countActiveAdministrators()` for clarity and consistency.

---

### Usage 5: SetupIntegrationTest.java:317

**Location**: `ru.ildar.schoolpoint.setup.SetupIntegrationTest`

**Code**:
```java
private long countAdmins() {
    return userRepository.countByRole(Role.ADMIN);
}
```

**Business Purpose**: Test helper method to count admins for verification.

**Current Implementation**: Uses `countByRole(Role.ADMIN)` which includes DELETED users.

**Correctness**: **INCORRECT** - Test may pass incorrectly if deleted admins are counted.

**Impact on Admin Invariant**: **MEDIUM RISK** - Tests may not accurately reflect production behavior.

**Required Fix**: Replace with `countActiveAdministrators()` for test accuracy.

---

### Usage 6: UserLifecycleServiceTest.java (multiple)

**Location**: `ru.ildar.schoolpoint.user.entity.UserLifecycleServiceTest`

**Code**: Multiple test mocks using `countByRoleAndStatusNot(Role.ADMIN, DELETED)`

**Business Purpose**: Unit tests for admin deletion protection.

**Current Implementation**: Uses `countByRoleAndStatusNot(Role.ADMIN, DELETED)` which correctly excludes DELETED users.

**Correctness**: **CORRECT** - Tests properly mock the correct behavior.

**Impact on Admin Invariant**: **NO RISK** - Tests are mocking the correct method.

**Required Fix**: Update mocks to use `countActiveAdministrators()` after refactoring.

---

## Summary of Issues

| Location | Method Used | Correctness | Risk Level | Required Action |
|----------|-------------|-------------|------------|------------------|
| AdminBootstrapInitializer:47 | existsByRole | ❌ Incorrect | HIGH | Replace with existsActiveAdministrator |
| SetupService:29 | existsByRole | ❌ Incorrect | HIGH | Replace with existsActiveAdministrator |
| SetupService:35 | existsByRole | ❌ Incorrect | HIGH | Replace with existsActiveAdministrator |
| UserLifecycleService:96 | countByRoleAndStatusNot | ✅ Correct | NONE | Replace with countActiveAdministrators (clarity) |
| SetupIntegrationTest:317 | countByRole | ❌ Incorrect | MEDIUM | Replace with countActiveAdministrators |
| UserLifecycleServiceTest (multiple) | countByRoleAndStatusNot | ✅ Correct | NONE | Update mocks after refactoring |

## Critical Findings

**High-Risk Issues**: 3 usages that can violate the administrator invariant
- AdminBootstrapInitializer
- SetupService (2 usages)

These usages count deleted administrators as valid, which can lead to:
1. System starting with no active administrators
2. Setup preventing creation of initial admin when system has no active admin
3. Violation of the critical business invariant

## Recommended Solution

1. **Introduce explicit methods**:
   - `boolean existsActiveAdministrator()`
   - `long countActiveAdministrators()`

2. **Replace all usages**:
   - Replace `existsByRole(Role.ADMIN)` with `existsActiveAdministrator()`
   - Replace `countByRole(Role.ADMIN)` with `countActiveAdministrators()`
   - Replace `countByRoleAndStatusNot(Role.ADMIN, DELETED)` with `countActiveAdministrators()`

3. **Deprecate ambiguous methods for admin integrity**:
   - Keep generic methods for other roles if needed
   - Add documentation warning against using them for admin integrity checks

4. **Add comprehensive tests**:
   - Repository integration tests for new methods
   - Service-level tests verifying deleted admin exclusion
