# Outbox Lease Ownership Lifecycle

## Overview

The outbox system implements a strict lease-based ownership model to ensure distributed coordination correctness. This document describes the ownership lifecycle, invariants, and failure modes.

---

## Ownership Model

### Authoritative Ownership Mechanism

**processing_token** is the ONLY authoritative ownership mechanism.

- **Type**: UUID
- **Purpose**: Uniquely identifies the current lease holder
- **Scope**: Distributed across all workers in the cluster
- **Validation**: All state transitions from PROCESSING must validate this token

### Informational Metadata

**locked_by** is informational metadata ONLY.

- **Type**: String (worker identifier)
- **Purpose**: Debugging and auditing
- **Scope**: Not used for ownership validation
- **Warning**: Never use locked_by for distributed coordination decisions

### Lease Expiration

**lease_expires_at** defines the lease lifetime.

- **Type**: Instant (timestamp)
- **Purpose**: Explicit lease expiration for recovery
- **Default Duration**: 5 minutes
- **Derivation**: processing_started_at + lease duration

---

## Ownership Invariants

### Database-Level Constraints

The following CHECK constraints enforce ownership invariants at the database level:

```sql
-- PROCESSING requires processing_token and lease_expires_at
CHECK (
    (status = 'PROCESSING' AND processing_token IS NOT NULL AND lease_expires_at IS NOT NULL)
    OR
    (status != 'PROCESSING')
)

-- PROCESSED cannot retain ownership fields
CHECK (
    (status = 'PROCESSED' AND processing_token IS NULL AND lease_expires_at IS NULL)
    OR
    (status != 'PROCESSED')
)

-- FAILED/DEAD cannot retain ownership fields
CHECK (
    (status IN ('FAILED', 'DEAD') AND processing_token IS NULL AND lease_expires_at IS NULL)
    OR
    (status NOT IN ('FAILED', 'DEAD'))
)
```

### Application-Level Validation

All repository-level conditional updates enforce:

```sql
-- Example: PROCESSED transition
UPDATE outbox_events 
SET status = 'PROCESSED', ...
WHERE id = :eventId 
AND processing_token = :processingToken
AND status = 'PROCESSING'
```

If the update returns 0 rows, ownership was lost and the operation aborts.

---

## Ownership Lifecycle

### 1. Lease Acquisition

**Trigger**: OutboxScheduler.processOutboxBatch()

**Handler**: OutboxLeaseService.acquireLeases()

**Flow**:
1. Select candidates with FOR UPDATE SKIP LOCKED
2. Generate unique processing_token for each event
3. Set status = PROCESSING
4. Set processing_token, locked_by, processing_started_at, lease_expires_at
5. Flush to database
6. Return events with acquired leases

**Database State**:
- status: PROCESSING
- processing_token: <UUID>
- locked_by: <workerId>
- processing_started_at: <now>
- lease_expires_at: <now + 5 minutes>

**Invariant**: processing_token is now the authoritative ownership identifier.

---

### 2. Lease Validation

**Trigger**: OutboxProcessorService.executeSingleEvent()

**Handler**: OutboxLeaseService.validateLease()

**Flow**:
1. Load event by ID
2. Check processing_token matches
3. Check status is PROCESSING
4. Check lease_expires_at > now

**Failure Modes**:
- Token mismatch → Ownership lost to another worker
- Status not PROCESSING → Event already completed/failed
- Lease expired → Lease was reclaimed by recovery

**Action**: Abort processing, log ownership loss warning.

---

### 3. Lease Completion (Success)

**Trigger**: OutboxProcessorService.executeSingleEvent() after successful event publishing

**Handler**: OutboxLeaseService.completeProcessing()

**Flow**:
1. Execute conditional UPDATE:
   ```sql
   UPDATE outbox_events 
   SET status = 'PROCESSED',
       processing_token = NULL,
       lease_expires_at = NULL,
       ...
   WHERE id = :eventId 
   AND processing_token = :processingToken
   AND status = 'PROCESSING'
   ```
2. Check update count
3. If 0 → Ownership lost during processing, abort
4. If 1 → Completion successful

**Database State**:
- status: PROCESSED
- processing_token: NULL
- lease_expires_at: NULL
- processed_at: <now>

**Invariant**: Ownership fields cleared, no further transitions possible.

---

### 4. Lease Completion (Failure)

**Trigger**: OutboxProcessorService.executeSingleEvent() after exception

**Handler**: OutboxLeaseService.failProcessing()

**Flow**:
1. Load event and validate ownership
2. Apply retry policy (FAILED vs DEAD)
3. Execute conditional UPDATE:
   ```sql
   UPDATE outbox_events 
   SET status = :status,
       next_retry_at = :nextRetryAt,
       processing_token = NULL,
       lease_expires_at = NULL,
       ...
   WHERE id = :eventId 
   AND processing_token = :processingToken
   AND status = 'PROCESSING'
   ```
4. Check update count
5. If 0 → Ownership lost during processing, abort
6. If 1 → Failure recorded

**Database State**:
- status: FAILED or DEAD
- processing_token: NULL
- lease_expires_at: NULL
- next_retry_at: <calculated by RetryPolicy>

**Invariant**: Ownership released, event available for re-acquisition (if FAILED).

---

### 5. Lease Recovery

**Trigger**: OutboxScheduler.recoverStuckEvents() or OutboxStartupRecovery

**Handler**: OutboxLeaseService.recoverStaleLeases()

**Flow**:
1. Find events with processing_started_at < (now - 5 minutes)
2. Use FOR UPDATE SKIP LOCKED to prevent recovery races
3. Apply retry policy to each event
4. Execute conditional UPDATE:
   ```sql
   UPDATE outbox_events 
   SET status = :status,
       next_retry_at = :nextRetryAt,
       processing_token = NULL,
       lease_expires_at = NULL,
       ...
   WHERE id = :eventId 
   AND processing_token = :processingToken
   AND status = 'PROCESSING'
   ```
5. Check update count
6. If 0 → Another recovery worker reclaimed it
7. If 1 → Recovery successful

**Database State**:
- status: FAILED or DEAD
- processing_token: NULL
- lease_expires_at: NULL
- next_retry_at: <calculated by RetryPolicy>

**Invariant**: Stale worker loses lease permanently, cannot complete or fail.

---

## Failure Modes

### Stale Worker Resurrection

**Scenario**:
1. Worker A acquires lease (token T1)
2. Worker A crashes or experiences long GC pause
3. Recovery worker B reclaims lease (token T1 cleared)
4. Worker A resumes, still has token T1
5. Worker A attempts completion

**Protection**:
- Conditional UPDATE checks processing_token = T1
- Update returns 0 rows (token no longer matches)
- Worker A aborts with ownership loss warning
- Event state remains correct (FAILED from recovery)

**Result**: No duplicate completion, no state corruption.

---

### Concurrent Recovery Workers

**Scenario**:
1. Multiple recovery workers detect same stuck event
2. Both attempt to reclaim simultaneously

**Protection**:
- FOR UPDATE SKIP LOCKED in recovery query
- Only one worker acquires row lock
- Other workers skip the event
- Conditional UPDATE with token validation

**Result**: Only one recovery worker succeeds, no race conditions.

---

### Lease Loss During Processing

**Scenario**:
1. Worker A acquires lease (token T1)
2. Worker A starts processing event
3. Recovery worker B reclaims lease (token T1 cleared)
4. Worker A completes event publishing
5. Worker A attempts completion

**Protection**:
- Conditional UPDATE checks processing_token = T1
- Update returns 0 rows (token no longer matches)
- Worker A aborts with ownership loss warning
- Event already in FAILED state from recovery

**Result**: Event may be published twice (acceptable), but state remains consistent.

---

## Architecture Layering

### Entity (OutboxEventEntity)

**Responsibility**: Pure state representation

**Does NOT**:
- Own distributed coordination logic
- Perform ownership validation
- Execute conditional updates

**DOES**:
- Hold state fields
- Provide getters for read access
- Provide controlled mutation methods (called by OutboxLeaseService only)

---

### Repository (OutboxEventRepository)

**Responsibility**: Database access with conditional updates

**DOES**:
- Execute SELECT FOR UPDATE SKIP LOCKED
- Execute conditional UPDATE with token validation
- Return update counts for ownership verification

**Does NOT**:
- Perform business logic
- Apply retry policy
- Validate business invariants

---

### Lease Service (OutboxLeaseService)

**Responsibility**: SINGLE authoritative source for distributed coordination

**DOES**:
- Acquire leases atomically
- Validate ownership
- Complete processing with token validation
- Fail processing with token validation
- Recover stale leases
- All ownership-sensitive operations

**Does NOT**:
- Deserialize event payloads
- Publish domain events
- Perform business logic

---

### Scheduler (OutboxScheduler)

**Responsibility**: Trigger coordination on schedule

**DOES**:
- Call OutboxLeaseService.acquireLeases()
- Call OutboxProcessorService.executeSingleEvent()
- Call OutboxLeaseService.recoverStaleLeases()
- Detach entities to prevent dirty-checking

**Does NOT**:
- Mutate entities directly
- Perform ownership validation
- Execute conditional updates

---

### Processor (OutboxProcessorService)

**Responsibility**: Execute event business logic

**DOES**:
- Deserialize event payload
- Publish domain events
- Call OutboxLeaseService for completion/failure

**Does NOT**:
- Perform ownership validation directly
- Execute conditional updates
- Mutate entity state

---

## Configuration

### Lease Duration

```properties
# Configured in OutboxLeaseService
# Default: 5 minutes
```

### Retry Policy

```properties
outbox.retry.max-retries=5
outbox.retry.base-delay-seconds=5
outbox.retry.enable-jitter=true
outbox.retry.jitter-factor=0.2
```

---

## Monitoring

### Key Metrics

- `outbox.ownership.loss` - Token mismatches (stale worker attempts)
- `outbox.events.recovered` - Stale lease recoveries
- `outbox.events.processing` - Currently leased events

### Alerting

- **Ownership Loss Spike**: Indicates worker crashes or network partitions
- **High Processing Count**: Indicates worker bottleneck or slow processing
- **Recovery Count**: Indicates worker instability

---

## Summary

The lease-based ownership model ensures:

1. **Exactly-Once Completion**: Only the lease holder can complete
2. **Stale Worker Safety**: Resurrected workers cannot corrupt state
3. **Cluster Safety**: Multiple workers coordinate without races
4. **Recovery Safety**: Only one recovery worker can reclaim a lease
5. **Database Invariants**: CHECK constraints prevent invalid states
6. **Clear Layering**: OutboxLeaseService is the single coordination authority
