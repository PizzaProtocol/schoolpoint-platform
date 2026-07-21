# Last Administrator Deletion - Sequence Diagrams

## Diagram 1: Successful Deletion of Regular User

```mermaid
sequenceDiagram
    participant Client
    participant AccountController
    participant AccountService
    participant UserLifecycleService
    participant UserRepository
    participant Database

    Client->>AccountController: DELETE /api/v1/account
    AccountController->>AccountService: deleteAccount(currentUser)
    AccountService->>UserRepository: findNonDeletedById(userId)
    UserRepository->>Database: SELECT user WHERE id = ? AND status <> DELETED
    Database-->>UserRepository: UserEntity (role: STUDENT)
    UserRepository-->>AccountService: UserEntity
    AccountService->>UserLifecycleService: softDelete(user, reason, actor)
    
    Note over UserLifecycleService: Check if role == ADMIN
    Note over UserLifecycleService: Role is STUDENT - skip validation
    
    UserLifecycleService->>UserLifecycleService: transition(user, DELETED, reason, actor)
    UserLifecycleService->>UserEntity: applyLifecycleTransition(DELETED, ...)
    UserLifecycleService->>UserRepository: save(user)
    UserRepository->>Database: UPDATE user SET status = DELETED, deleted_at = NOW()
    UserLifecycleService->>UserRepository: save(history)
    UserRepository->>Database: INSERT user_status_history
    
    UserLifecycleService-->>AccountService: (void)
    AccountService-->>AccountController: (void)
    AccountController-->>Client: 204 No Content
```

## Diagram 2: Successful Deletion of Admin (Multiple Admins Exist)

```mermaid
sequenceDiagram
    participant Client
    participant AccountController
    participant AccountService
    participant UserLifecycleService
    participant UserRepository
    participant Database

    Client->>AccountController: DELETE /api/v1/account
    AccountController->>AccountService: deleteAccount(currentUser)
    AccountService->>UserRepository: findNonDeletedById(userId)
    UserRepository->>Database: SELECT user WHERE id = ? AND status <> DELETED
    Database-->>UserRepository: UserEntity (role: ADMIN)
    UserRepository-->>AccountService: UserEntity
    AccountService->>UserLifecycleService: softDelete(user, reason, actor)
    
    Note over UserLifecycleService: Check if role == ADMIN
    Note over UserLifecycleService: Role is ADMIN - validate
    
    UserLifecycleService->>UserRepository: countByRoleAndStatusNot(ADMIN, DELETED)
    UserRepository->>Database: SELECT COUNT(*) FROM users WHERE role = ADMIN AND status <> DELETED
    Database-->>UserRepository: count = 3
    UserRepository-->>UserLifecycleService: 3
    
    Note over UserLifecycleService: count > 1 - proceed with deletion
    
    UserLifecycleService->>UserLifecycleService: transition(user, DELETED, reason, actor)
    UserLifecycleService->>UserEntity: applyLifecycleTransition(DELETED, ...)
    UserLifecycleService->>UserRepository: save(user)
    UserRepository->>Database: UPDATE user SET status = DELETED, deleted_at = NOW()
    UserLifecycleService->>UserRepository: save(history)
    UserRepository->>Database: INSERT user_status_history
    
    UserLifecycleService-->>AccountService: (void)
    AccountService-->>AccountController: (void)
    AccountController-->>Client: 204 No Content
```

## Diagram 3: Blocked Deletion of Last Admin

```mermaid
sequenceDiagram
    participant Client
    participant AccountController
    participant AccountService
    participant UserLifecycleService
    participant UserRepository
    participant Database

    Client->>AccountController: DELETE /api/v1/account
    AccountController->>AccountService: deleteAccount(currentUser)
    AccountService->>UserRepository: findNonDeletedById(userId)
    UserRepository->>Database: SELECT user WHERE id = ? AND status <> DELETED
    Database-->>UserRepository: UserEntity (role: ADMIN)
    UserRepository-->>AccountService: UserEntity
    AccountService->>UserLifecycleService: softDelete(user, reason, actor)
    
    Note over UserLifecycleService: Check if role == ADMIN
    Note over UserLifecycleService: Role is ADMIN - validate
    
    UserLifecycleService->>UserRepository: countByRoleAndStatusNot(ADMIN, DELETED)
    UserRepository->>Database: SELECT COUNT(*) FROM users WHERE role = ADMIN AND status <> DELETED
    Database-->>UserRepository: count = 1
    UserRepository-->>UserLifecycleService: 1
    
    Note over UserLifecycleService: count == 1 - throw exception
    
    UserLifecycleService-->>AccountService: CannotDeleteLastAdminException
    AccountService-->>AccountController: CannotDeleteLastAdminException
    AccountController-->>Client: 400 Bad Request (code: CANNOT_DELETE_LAST_ADMIN)
    
    Note over Database: Transaction rolls back - no state changes
```

## Diagram 4: Concurrent Deletion Attempts (Race Condition)

```mermaid
sequenceDiagram
    participant Client1
    participant Client2
    participant AccountService
    participant UserLifecycleService
    participant UserRepository
    participant Database

    par Thread 1
        Client1->>AccountService: deleteAccount(admin1)
        AccountService->>UserRepository: findNonDeletedById(admin1Id)
        UserRepository-->>AccountService: UserEntity (role: ADMIN)
        AccountService->>UserLifecycleService: softDelete(admin1, ...)
        UserLifecycleService->>UserRepository: countByRoleAndStatusNot(ADMIN, DELETED)
        UserRepository->>Database: SELECT COUNT(*) WHERE role = ADMIN AND status <> DELETED
        Database-->>UserRepository: count = 2
        UserRepository-->>UserLifecycleService: 2
        Note over UserLifecycleService: count > 1 - proceed
    and Thread 2
        Client2->>AccountService: deleteAccount(admin2)
        AccountService->>UserRepository: findNonDeletedById(admin2Id)
        UserRepository-->>AccountService: UserEntity (role: ADMIN)
        AccountService->>UserLifecycleService: softDelete(admin2, ...)
        UserLifecycleService->>UserRepository: countByRoleAndStatusNot(ADMIN, DELETED)
        UserRepository->>Database: SELECT COUNT(*) WHERE role = ADMIN AND status <> DELETED
        Database-->>UserRepository: count = 2
        UserRepository-->>UserLifecycleService: 2
        Note over UserLifecycleService: count > 1 - proceed
    end
    
    Note over UserLifecycleService,Database: Both threads proceed - potential race condition
    Note over UserLifecycleService,Database: Solution: Add @Version to UserEntity for optimistic locking
```

## Component Interactions

### Key Components

1. **AccountController** - REST endpoint for self-service account deletion
2. **AccountService** - Application service for account operations
3. **UserLifecycleService** - Domain service enforcing lifecycle transitions and business rules
4. **UserRepository** - Data access layer with query methods
5. **Database** - Persistent storage

### Critical Validation Point

The validation occurs in `UserLifecycleService.softDelete()`:

```
if (user.getRole() == Role.ADMIN) {
    long adminCount = userRepository.countByRoleAndStatusNot(Role.ADMIN, UserStatus.DELETED);
    if (adminCount == 1) {
        throw new CannotDeleteLastAdminException();
    }
}
```

This is the **single point of enforcement** for the business invariant.

### Transaction Boundaries

- `@Transactional` on `UserLifecycleService.softDelete()`
- Exception causes automatic rollback
- No partial state changes possible

### Error Propagation

```
CannotDeleteLastAdminException
    ↓
AccountService (propagates)
    ↓
AccountController (propagates)
    ↓
GlobalExceptionHandler (maps to HTTP response)
    ↓
Client: 400 Bad Request with error code CANNOT_DELETE_LAST_ADMIN
```
