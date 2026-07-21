# Outbox Pattern Architectural Analysis & Refactoring Plan

## Current Architectural Flaws

### 1. **CRITICAL: Insufficient Distributed Ownership Model**
**Problem**: Current ownership model (status=PROCESSING, locked_by, locked_at) is vulnerable to race conditions in distributed environments.

**Scenario**:
- Worker A acquires event, sets PROCESSING, locked_by=A, locked_at=T1
- Worker A crashes or experiences long GC pause
- Recovery worker B reclaims event after timeout, sets FAILED
- Worker A resumes, still has event in memory, marks it PROCESSED
- Result: Event published twice, state corruption

**Root Cause**: No atomic ownership token validation during completion.

**Impact**: Duplicate event publishing, state machine corruption, exactly-once guarantee violation.

---

### 2. **CRITICAL: ThreadLocal Hidden Infrastructure Coupling**
**Problem**: `OutboxMessageContext` uses ThreadLocal for implicit event identity propagation.

**Issues**:
- Hidden dependency on thread-scoped state
- Breaks with async/reactive execution models
- Not visible in method signatures
- Difficult to test and reason about
- Violates explicit over implicit principle

**Impact**: Hidden coupling, difficult debugging, async incompatibility.

---

### 3. **CRITICAL: Fragile Aspect Argument Matching**
**Problem**: `@Around(... && args(event))` only works for single-parameter handlers.

**Failure Modes**:
- `handle(MembershipCreatedEvent event, Metadata metadata)` - FAILS
- `handle(String tenantId, MembershipCreatedEvent event)` - FAILS
- `handle(DomainEvent event, String correlationId)` - FAILS

**Impact**: Handler signature restrictions, runtime failures.

---

### 4. **PERFORMANCE: O(n) Reverse Lookup in EventTypeRegistry**
**Problem**: `getTypeKey()` performs stream scan over all registry entries.

**Impact**:
- O(n) complexity for every event serialization
- Unnecessary CPU overhead
- Scales poorly with event type count

---

### 5. **DESIGN: Infrastructure Logic in Domain Entity**
**Problem**: `OutboxEventEntity.calculateNextRetryAt()` contains infrastructure timing logic.

**Violation**: Domain purity - entity should only represent state, not orchestration.

**Impact**: Tight coupling, difficult to test retry policies independently.

---

### 6. **CORRECTNESS: Unsafe entityManager.clear()**
**Problem**: Global persistence context invalidation affects all entities in transaction.

**Risk**:
- May detach unrelated entities
- Future transactional expansion unsafe
- Side effects on concurrent operations

**Impact**: Potential data loss, transactional isolation violations.

---

### 7. **CORRECTNESS: Recovery Without Row Locking**
**Problem**: `findStuckEvents()` lacks `FOR UPDATE SKIP LOCKED`.

**Scenario**:
- Multiple recovery workers detect same stuck event
- Both attempt to reclaim simultaneously
- Race condition on state transition

**Impact**: Duplicate recovery attempts, inconsistent state.

---

### 8. **OPERATIONAL: No Startup Recovery**
**Problem**: Stale PROCESSING events persist indefinitely after node death.

**Impact**:
- Events never processed
- Manual intervention required
- Operational burden

---

### 9. **OPERATIONAL: Unbounded Table Growth**
**Problem**: No cleanup strategy for processed_events, PROCESSED, or DEAD rows.

**Impact**:
- Database storage exhaustion
- Query performance degradation
- Manual cleanup required

---

### 10. **OBSERVABILITY: Insufficient Production Monitoring**
**Problem**: No metrics for outbox system health.

**Missing Metrics**:
- Pending/processing/failed/dead event counts
- Processing latency
- Retry counts
- Recovery operations
- Duplicate detection

**Impact**: Blind operational monitoring, difficult troubleshooting.

---

### 11. **TESTING: No Distributed Correctness Tests**
**Problem**: No integration tests for concurrent scenarios.

**Missing Test Coverage**:
- Concurrent worker correctness
- SKIP LOCKED behavior
- Duplicate publish prevention
- Stale worker ownership loss
- Recovery race conditions

**Impact**: Undetected distributed bugs in production.

---

## Refactoring Strategy

### Phase 1: Critical Correctness Fixes (P0)
1. Add processing_token lease model
2. Remove ThreadLocal coupling
3. Fix aspect argument matching
4. Add SKIP LOCKED to recovery
5. Replace entityManager.clear() with targeted detach

### Phase 2: Performance & Design (P1)
6. Bidirectional EventTypeRegistry
7. Extract RetryPolicy service
8. Startup recovery sweep

### Phase 3: Operational Excellence (P2)
9. Retention cleanup jobs
10. Micrometer metrics integration

### Phase 4: Testing (P3)
11. Integration tests with Testcontainers

---

## Distributed Systems Guarantees After Refactoring

### Exactly-Once Semantics (Approximation)
- **Duplicate Prevention**: Processing token ensures only one worker can complete
- **Idempotent Handlers**: Explicit event identity in aspect
- **Ownership Validation**: Token mismatch aborts completion

### Fault Tolerance
- **Worker Crash Recovery**: Startup sweep reclaims stale PROCESSING events
- **Stale Ownership**: Token validation prevents zombie worker completion
- **Retry Backoff**: Exponential backoff with configurable policy
- **Dead Letter**: Max retries with DEAD state for manual inspection

### Cluster Safety
- **SKIP LOCKED**: Concurrent workers don't block each other
- **Recovery Isolation**: Recovery workers use SKIP LOCKED to avoid races
- **Lease Expiration**: Timeout-based ownership reclamation

### Operational Resilience
- **Metrics**: Real-time observability
- **Cleanup**: Automated retention management
- **Logging**: Structured logs with correlation IDs
- **Testing**: Integration tests validate distributed behavior
