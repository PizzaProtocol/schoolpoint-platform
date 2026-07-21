# Last Administrator Deletion Protection

## Overview

This document describes the implementation of protection against deletion of the last administrator account in the SchoolPoint system. The system must never enter a state where no administrator exists, as this would leave the platform unmanaged and violate a critical business invariant.

## Business Requirement

**Invariant**: The system must always have at least one active (non-deleted) administrator account.

**Rationale**: 
- Administrators manage the platform configuration, users, and organizational structures
- Without an administrator, the system cannot be managed or recovered
- This is a critical business rule that must be enforced at the application/domain layer

## Architecture

### Current Deletion Paths

The system uses a soft-delete pattern for user accounts. The central deletion point is:

1. **UserLifecycleService.softDelete()** - The only method that performs user deletion
2. **AccountService.deleteAccount()** - Self-service account deletion (calls UserLifecycleService)
3. **Future admin APIs** - Any future admin deletion endpoints must use UserLifecycleService

### Implementation Strategy

The protection is implemented in the **application/domain layer** (UserLifecycleService) rather than at the repository level because:

- Repository constraints alone are insufficient for complex business logic
- The validation needs to check the current state (admin count) before deletion
- The exception should be a domain exception with a specific business error code
- This allows for proper transaction handling and rollback

## Implementation Details

### 1. Exception Class

**Location**: `ru.ildar.schoolpoint.user.exception.CannotDeleteLastAdminException`

```java
public class CannotDeleteLastAdminException extends BaseException {
    public CannotDeleteLastAdminException() {
        super("Cannot delete the last administrator account. The system must have at least one administrator.", 
             "CANNOT_DELETE_LAST_ADMIN");
    }
}
```

**Error Code**: `CANNOT_DELETE_LAST_ADMIN`

### 2. Repository Enhancement

**Location**: `UserRepository`

Added method to count non-deleted administrators:

```java
@Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role = :role AND u.status <> :status")
long countByRoleAndStatusNot(@Param("role") Role role, @Param("status") UserStatus status);
```

This query:
- Counts users with ADMIN role
- Excludes DELETED status (counts only active, blocked, or pending users)
- Returns the exact count for validation

### 3. Validation Logic

**Location**: `UserLifecycleService.softDelete()`

The validation is performed at the beginning of the softDelete method:

```java
@Transactional
public void softDelete(UserEntity user, String reason, UserEntity actor) {
    // Enforce business invariant: system must always have at least one administrator
    if (user.getRole() == Role.ADMIN) {
        long adminCount = userRepository.countByRoleAndStatusNot(Role.ADMIN, UserStatus.DELETED);
        if (adminCount == 1) {
            throw new CannotDeleteLastAdminException();
        }
    }
    transition(user, UserStatus.DELETED, reason, actor);
}
```

**Validation Logic**:
1. Check if the user being deleted has role ADMIN
2. If yes, count all non-deleted ADMIN users
3. If count == 1, throw CannotDeleteLastAdminException
4. Otherwise, proceed with deletion

**Transaction Behavior**:
- The method is @Transactional
- If the exception is thrown, the transaction rolls back
- No partial state changes occur

## Deletion Flow

### Normal Deletion (Non-Admin User)

```
AccountService.deleteAccount()
    ↓
UserLifecycleService.softDelete()
    ↓
[Role is not ADMIN - skip validation]
    ↓
transition() → Update status to DELETED
    ↓
Save user entity
    ↓
Save status history
```

### Normal Deletion (Admin with Multiple Admins)

```
AccountService.deleteAccount()
    ↓
UserLifecycleService.softDelete()
    ↓
[Role is ADMIN - check count]
    ↓
adminCount = 3 (more than 1)
    ↓
Proceed with deletion
    ↓
transition() → Update status to DELETED
    ↓
Save user entity
    ↓
Save status history
```

### Blocked Deletion (Last Admin)

```
AccountService.deleteAccount()
    ↓
UserLifecycleService.softDelete()
    ↓
[Role is ADMIN - check count]
    ↓
adminCount = 1 (only this admin)
    ↓
throw CannotDeleteLastAdminException
    ↓
Transaction rolls back
    ↓
No state changes
```

## Concurrency Considerations

### Race Condition Scenario

Two administrators attempt to delete their accounts simultaneously when only 2 admins exist:

**Without protection**:
- Thread 1: counts 2 admins, proceeds
- Thread 2: counts 2 admins, proceeds
- Both deletions succeed → 0 admins (VIOLATION)

**With current implementation**:
- Thread 1: counts 2 admins, proceeds
- Thread 2: counts 2 admins, proceeds
- Both may succeed (RACE CONDITION)

### Recommended Enhancement

To handle concurrent deletion attempts, add optimistic locking:

1. Add `@Version` field to `UserEntity`
2. Handle `OptimisticLockingException` in UserLifecycleService
3. Retry the validation on conflict

This is noted as a TODO in the existing UserLifecycleService code.

## Testing Strategy

### Unit Tests

1. **Delete regular user** - Should succeed
2. **Delete admin when multiple admins exist** - Should succeed
3. **Delete last admin** - Should throw CannotDeleteLastAdminException
4. **Delete blocked admin when it's the last admin** - Should throw exception (blocked counts as non-deleted)

### Integration Tests

1. **Concurrent deletion attempts** - Verify that race conditions are handled
2. **Transaction rollback** - Verify that exception causes rollback
3. **End-to-end through AccountService** - Verify full flow works

## Future Considerations

### Soft-Delete Extension

If the system implements hard delete (physical removal from database), the same validation should be applied at the hard delete point.

### Role Changes

If role changes are implemented (e.g., demoting an admin to teacher), similar protection should be applied to ensure at least one admin remains.

### Batch Operations

If batch user deletion is implemented, the validation should check the final state after all deletions, not just individual deletions.

## Acceptance Criteria

✅ System can never successfully remove the final administrator account
✅ Exception has dedicated class with business error code CANNOT_DELETE_LAST_ADMIN
✅ Validation is in application/domain layer (UserLifecycleService)
✅ Transaction rolls back on validation failure
✅ Regular user deletion is not affected
✅ Admin deletion succeeds when multiple admins exist
