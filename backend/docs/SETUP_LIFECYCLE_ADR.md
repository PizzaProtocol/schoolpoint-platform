# ADR: Setup Lifecycle and Administrator Integrity

## Status
Accepted

## Context
SchoolPoint requires a robust mechanism for system initialization and administrator management. The system must:
1. Ensure at least one administrator always exists (business invariant)
2. Provide a setup process for initial administrator creation
3. Handle startup scenarios correctly (fresh deployment, production with data)
4. Prevent inconsistent system states
5. Follow Clean Architecture principles with proper bounded context separation

## Decision

### System Lifecycle States

```
NOT_INITIALIZED
    ↓ (создание первого администратора через Setup или Bootstrap)
ADMINISTRATOR_EXISTS
    ↓ (создание первой организации через Organization context)
SYSTEM_READY
```

### Administrator Invariant Protection

**Core Principle:** The system must always have at least one non-deleted administrator.

**Definition of Non-Deleted Administrator:**
- Role: ADMIN
- Status: ACTIVE, BLOCKED, or PENDING_EMAIL_VERIFICATION
- Excludes: DELETED

**Protection Mechanisms:**

1. **Deletion Protection:**
   - `UserLifecycleService.softDelete()` calls `AdministratorIntegrityService.ensureAdminCanBeDeleted()`
   - Throws `CannotDeleteLastAdminException` if attempting to delete the last administrator
   - Hard delete is prevented at repository level

2. **Role Change Protection:**
   - `AdministratorIntegrityService.ensureRoleChangeAllowed()` validates role changes
   - Throws `AdministratorMissingException` if changing the last admin's role away from ADMIN
   - Ready for future use when role change functionality is implemented

3. **Blocking Policy:**
   - Blocking the last administrator is ALLOWED
   - Rationale: Blocking is reversible (can be unblocked), deletion is not
   - Different business semantics require different handling

### Bootstrap Configuration

**AdminProperties Configuration:**

```yaml
app:
  admin:
    enabled: true              # Enable/disable bootstrap (default: true)
    username: admin
    email: admin@schoolpoint.ru
    password: ${ADMIN_PASSWORD}
    display-name: System Administrator
    sync-on-startup: false     # Sync existing admin credentials (default: false)
    allow-insecure-passwords: false  # Allow weak passwords (default: false)
```

**Bootstrap Behavior:**

| Scenario | enabled=true | enabled=false |
|----------|--------------|---------------|
| No admin exists | Create admin with WARNING log | Fail-fast with CRITICAL error |
| Admin exists | Skip or sync based on sync-on-startup | Skip |
| Multiple admins | Throw integrity violation | Throw integrity violation |

**Startup Integrity Check:**

- **Fresh deployment (no data):** Bootstrap creates admin with WARNING log
- **Production with data, no admin:** If enabled=false, fail-fast with CRITICAL error
- **Production with data, admin exists:** Bootstrap skips

**Rationale for Fail-Fast:**
- Production system with data should not have missing administrators
- Automatic admin creation hides security problems
- Fail-fast makes issues visible and requires manual intervention

### Setup Process

**Setup Service:**
- Endpoint: `POST /api/setup/admin`
- Creates initial administrator from user input
- Protected from repeated calls via `administratorExists()` check
- Throws `SetupAlreadyCompletedException` if admin already exists

**Setup vs Bootstrap:**
- **Setup:** User-initiated, interactive, creates admin from UI input
- **Bootstrap:** System-initiated, automated, creates admin from configuration
- Both respect the same administrator invariant

### Bounded Context Separation

**Setup Context:**
- Responsible for: User identity, initial administrator creation
- Does NOT: Create organizations, manage memberships

**Organization Context:**
- Responsible for: Organization management, membership lifecycle
- Does NOT: Create users, manage system-wide roles

**Rationale:**
- Clean Architecture requires bounded context separation
- Setup and Organization are different domains
- Separation improves maintainability and testability
- Organizations can be created independently after Setup

## Consequences

### Positive
1. **Robust invariant protection:** System cannot be left without administrators
2. **Clear separation of concerns:** Setup and Organization contexts are properly separated
3. **Configurable bootstrap:** Production systems can disable automatic admin creation
4. **Fail-fast for inconsistencies:** Problems are visible rather than hidden
5. **Well-documented lifecycle:** System states and transitions are explicit

### Negative
1. **Additional configuration:** New `enabled` flag requires understanding
2. **Production setup:** Must set `enabled=false` for production with existing data
3. **Manual intervention required:** Fail-fast scenarios require manual fix

### Risks
1. **Misconfiguration:** Setting `enabled=false` in fresh deployment will cause startup failure
2. **Mitigation:** Default is `enabled=true`, clear error messages guide operators

## Alternatives Considered

### Alternative 1: Single Service for All Admin Operations
**Rejected:** Would create a God Service violating Single Responsibility Principle

### Alternative 2: Separate Admin Query Service
**Rejected:** Unnecessary complexity for bootstrap-specific query operations

### Alternative 3: Setup Creates Organization
**Rejected:** Violates bounded context separation, mixes domains

### Alternative 4: Always Allow Admin Creation
**Rejected:** Hides security problems in production, allows inconsistent states

## Implementation

### Files Changed
1. `AdminProperties.java` - Added `enabled` flag
2. `AdminBootstrapService.java` - Added fail-fast logic and WARNING logs
3. `AdminBootstrapIntegrationTest.java` - Added tests for disabled bootstrap

### Files Unchanged (Already Correct)
1. `AdministratorIntegrityService.java` - Already implements invariant protection
2. `UserLifecycleService.java` - Already integrates deletion protection
3. `SetupService.java` - Already implements Setup protection
4. `UserRepository.java` - Already optimized with derived queries

## References
- [AdministratorIntegrityService.java](../src/main/java/ru/ildar/schoolpoint/user/service/AdministratorIntegrityService.java)
- [UserLifecycleService.java](../src/main/java/ru/ildar/schoolpoint/user/entity/UserLifecycleService.java)
- [SetupService.java](../src/main/java/ru/ildar/schoolpoint/setup/service/SetupService.java)
- [AdminBootstrapService.java](../src/main/java/ru/ildar/schoolpoint/bootstrap/AdminBootstrapService.java)
