# Administrator Integrity Concurrency Protection Strategy

## Problem Statement

The system must enforce the invariant: "There must always be at least one non-deleted administrator."

### Race Condition Scenario

**Initial State**: Admin A, Admin B (2 administrators)

**Transaction T1**: Deletes Admin A
- Reads admin count: 2
- Proceeds with deletion

**Transaction T2**: Deletes Admin B
- Reads admin count: 2
- Proceeds with deletion

**Result**: 0 administrators remain
**Invariant Violated**: System has no administrators

This is a classic check-then-act race condition.

---

## Concurrency Protection Strategies

### Strategy 1: Pessimistic Locking

**Approach**: Lock the entire administrators table or a dedicated lock row before checking count.

**Implementation**:
```java
@Transactional
public void ensureAdminCanBeDeleted(UserEntity user) {
    if (user.getRole() == Role.ADMIN) {
        // Lock all admin rows for update
        List<UserEntity> admins = userRepository.findAllByRoleForUpdate(Role.ADMIN);
        long adminCount = admins.stream()
            .filter(a -> a.getStatus() != UserStatus.DELETED)
            .count();
        if (adminCount == 1) {
            throw new CannotDeleteLastAdminException();
        }
    }
}
```

**Pros**:
- Simple to understand
- Guarantees correctness
- No need for version fields

**Cons**:
- Performance impact: locks entire admin table
- Deadlock potential if multiple operations lock different tables
- Reduced concurrency: only one admin operation at a time
- Database-specific syntax (FOR UPDATE)

**Suitability**: Low - Too restrictive for typical admin operations

---

### Strategy 2: Optimistic Locking with Version Field

**Approach**: Add a `version` field to `UserEntity` and use it to detect concurrent modifications.

**Implementation**:
```java
@Entity
public class UserEntity {
    @Version
    private Long version;
    // ... other fields
}

@Transactional
public void ensureAdminCanBeDeleted(UserEntity user) {
    if (user.getRole() == Role.ADMIN) {
        long adminCount = countAdministrators();
        if (adminCount == 1) {
            throw new CannotDeleteLastAdminException();
        }
    }
}

// On delete, version check happens automatically
@Transactional
public void softDelete(UserEntity user, String reason, UserEntity actor) {
    administratorIntegrityService.ensureAdminCanBeDeleted(user);
    // This will fail with OptimisticLockException if version changed
    userRepository.save(user);
}
```

**Pros**:
- Standard JPA pattern
- No database locks
- Good performance
- Works well for low-contention scenarios

**Cons**:
- Requires schema change (add version column)
- Doesn't prevent the race condition directly - only detects it
- Need retry logic on OptimisticLockException
- Still vulnerable to the specific admin deletion race

**Suitability**: Medium - Good general pattern but doesn't solve the specific admin deletion race

---

### Strategy 3: Integrity Lock Row (Recommended)

**Approach**: Create a dedicated lock table with a single row that tracks the minimum admin count. Use `SELECT FOR UPDATE` to lock this row before checking admin count.

**Implementation**:
```sql
CREATE TABLE admin_integrity_lock (
    id INT PRIMARY KEY,
    min_admin_count INT NOT NULL DEFAULT 1,
    locked_at TIMESTAMP
);
INSERT INTO admin_integrity_lock (id, min_admin_count) VALUES (1, 1);
```

```java
@Entity
@Table(name = "admin_integrity_lock")
public class AdminIntegrityLock {
    @Id
    private Integer id;
    private Integer minAdminCount;
    private LocalDateTime lockedAt;
}

@Repository
public interface AdminIntegrityLockRepository extends JpaRepository<AdminIntegrityLock, Integer> {
    @Query("SELECT l FROM AdminIntegrityLock l WHERE l.id = 1 FOR UPDATE")
    AdminIntegrityLock lockForUpdate();
}

@Service
public class AdministratorIntegrityService {
    @Transactional
    public void ensureAdminCanBeDeleted(UserEntity user) {
        if (user.getRole() == Role.ADMIN) {
            // Lock the integrity row
            AdminIntegrityLock lock = lockRepository.lockForUpdate();
            
            long adminCount = countAdministrators();
            if (adminCount == 1) {
                throw new CannotDeleteLastAdminException();
            }
        }
    }
}
```

**Pros**:
- Minimal performance impact (single row lock)
- Guarantees correctness
- Simple to understand
- No schema changes to UserEntity
- Can extend to track other integrity constraints

**Cons**:
- Requires new table
- Database-specific (FOR UPDATE)
- Slight complexity increase

**Suitability**: High - Best balance of correctness, performance, and simplicity

---

### Strategy 4: Serialized Admin Operations with Queue

**Approach**: Serialize all admin-related operations through a message queue or in-memory queue.

**Implementation**:
```java
@Service
public class AdministratorIntegrityService {
    private final Semaphore adminOperationSemaphore = new Semaphore(1);

    public void ensureAdminCanBeDeleted(UserEntity user) {
        if (user.getRole() == Role.ADMIN) {
            try {
                adminOperationSemaphore.acquire();
                try {
                    long adminCount = countAdministrators();
                    if (adminCount == 1) {
                        throw new CannotDeleteLastAdminException();
                    }
                } finally {
                    adminOperationSemaphore.release();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new BusinessException("Operation interrupted");
            }
        }
    }
}
```

**Pros**:
- No database changes
- Simple to implement
- Works across multiple database instances (if distributed queue)

**Cons**:
- Only works for single JVM (in-memory semaphore)
- Distributed queue adds complexity
- Bottleneck for admin operations
- Doesn't work with horizontal scaling without distributed queue

**Suitability**: Low - Not suitable for distributed systems

---

### Strategy 5: Database Constraint with Trigger

**Approach**: Use a database trigger to prevent deletion of the last admin.

**Implementation**:
```sql
CREATE OR REPLACE FUNCTION prevent_last_admin_deletion()
RETURNS TRIGGER AS $$
DECLARE
    admin_count INT;
BEGIN
    IF OLD.role = 'ADMIN' AND OLD.status <> 'DELETED' THEN
        SELECT COUNT(*) INTO admin_count
        FROM users
        WHERE role = 'ADMIN' AND status <> 'DELETED';
        
        IF admin_count = 1 THEN
            RAISE EXCEPTION 'Cannot delete the last administrator';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_admin_integrity
BEFORE UPDATE ON users
FOR EACH ROW
WHEN (NEW.status = 'DELETED' AND OLD.status <> 'DELETED')
EXECUTE FUNCTION prevent_last_admin_deletion();
```

**Pros**:
- Enforced at database level
- Cannot be bypassed by application code
- No application-level locking needed

**Cons**:
- Database-specific
- Harder to test
- Business logic in database
- Error handling less flexible
- Doesn't work well with soft deletes (trigger complexity)

**Suitability**: Low - Violates separation of concerns, database-specific

---

## Recommended Strategy: Integrity Lock Row (Strategy 3)

### Rationale

1. **Correctness**: Guarantees the invariant by serializing admin integrity checks
2. **Performance**: Minimal impact - single row lock is very fast
3. **Simplicity**: Easy to understand and maintain
4. **Extensibility**: Can be extended for other integrity constraints
5. **No Schema Changes**: Doesn't require modifying UserEntity
6. **Database Agnostic**: FOR UPDATE is widely supported

### Implementation Plan

1. Create `admin_integrity_lock` table
2. Add `AdminIntegrityLock` entity and repository
3. Update `AdministratorIntegrityService` to use lock row
4. Add tests for concurrent deletion scenarios
5. Document the locking strategy

### Trade-offs

| Aspect | Impact | Mitigation |
|--------|--------|------------|
| Performance | Minimal (single row lock) | Lock duration is very short (just count query) |
| Complexity | Low (one new table) | Well-documented pattern |
| Scalability | High (single row scales well) | Lock contention is rare for admin operations |
| Maintainability | High (clear intent) | Dedicated table makes purpose obvious |

---

## Concurrency Test Plan

### Test 1: Concurrent Deletion of Two Admins

**Setup**: Create 2 administrators (Admin A, Admin B)

**Action**: 
- Thread 1 attempts to delete Admin A
- Thread 2 attempts to delete Admin B
- Both execute simultaneously

**Expected**: One deletion succeeds, one fails with CannotDeleteLastAdminException

**Implementation**:
```java
@Test
void concurrentDeletionOfTwoAdmins_oneFails() throws Exception {
    // Create 2 admins
    UserEntity admin1 = createAdmin("admin1");
    UserEntity admin2 = createAdmin("admin2");
    
    CountDownLatch startLatch = new CountDownLatch(1);
    CountDownLatch completionLatch = new CountDownLatch(2);
    AtomicInteger successCount = new AtomicInteger(0);
    AtomicInteger failureCount = new AtomicInteger(0);
    
    // Thread 1
    CompletableFuture.runAsync(() -> {
        try {
            startLatch.await();
            userLifecycleService.softDelete(admin1, "Test", admin1);
            successCount.incrementAndGet();
        } catch (CannotDeleteLastAdminException e) {
            failureCount.incrementAndGet();
        } finally {
            completionLatch.countDown();
        }
    });
    
    // Thread 2
    CompletableFuture.runAsync(() -> {
        try {
            startLatch.await();
            userLifecycleService.softDelete(admin2, "Test", admin2);
            successCount.incrementAndGet();
        } catch (CannotDeleteLastAdminException e) {
            failureCount.incrementAndGet();
        } finally {
            completionLatch.countDown();
        }
    });
    
    startLatch.countDown();
    completionLatch.await(5, TimeUnit.SECONDS);
    
    assertEquals(1, successCount.get());
    assertEquals(1, failureCount.get());
    assertEquals(1, administratorIntegrityService.countAdministrators());
}
```

### Test 2: Concurrent Deletion with Last Admin

**Setup**: Create 1 administrator (Admin A)

**Action**: 
- Thread 1 attempts to delete Admin A
- Thread 2 attempts to delete Admin A
- Both execute simultaneously

**Expected**: Both fail with CannotDeleteLastAdminException

### Test 3: Concurrent Deletion with Multiple Admins

**Setup**: Create 3 administrators (Admin A, Admin B, Admin C)

**Action**: 
- Thread 1 attempts to delete Admin A
- Thread 2 attempts to delete Admin B
- Thread 3 attempts to delete Admin C
- All execute simultaneously

**Expected**: Two deletions succeed, one fails (last one)

### Test 4: Concurrent Role Change and Deletion

**Setup**: Create 2 administrators (Admin A, Admin B)

**Action**: 
- Thread 1 attempts to change Admin A's role to STUDENT
- Thread 2 attempts to delete Admin B
- Both execute simultaneously

**Expected**: One succeeds, one fails (depending on timing)

---

## Conclusion

The **Integrity Lock Row** strategy provides the best balance of correctness, performance, and maintainability for protecting the administrator integrity invariant against concurrent operations. It is a well-established pattern that is easy to implement, test, and understand.

The next step is to implement this strategy and add comprehensive concurrency tests to validate the protection.
