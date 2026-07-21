# Outbox Pattern Distributed Systems Guarantees

## Overview

The refactored outbox implementation provides production-grade distributed systems guarantees for event processing in a clustered Spring Boot application with PostgreSQL.

---

## Exactly-Once Semantics (Approximation)

### Lease-Based Ownership
- **Processing Token**: Each event acquisition generates a unique UUID token
- **Token Validation**: Completion only succeeds if token matches current ownership
- **Stale Worker Prevention**: Workers that resume after timeout cannot complete events they no longer own
- **Atomic Completion**: `UPDATE ... WHERE processing_token = ?` ensures atomic ownership check

### Idempotent Handlers
- **Explicit Event Identity**: DomainEvent interface requires `eventId()` method
- **No ThreadLocal Coupling**: Removed hidden context propagation
- **Duplicate Detection**: ProcessedEventRepository with unique constraint prevents duplicate handler execution
- **Flexible Signatures**: Aspect dynamically inspects method arguments for DomainEvent parameter

### Failure Isolation
- **REQUIRES_NEW Propagation**: Each event executes in isolated transaction
- **Targeted Detach**: Only processed events detached, avoiding global persistence context invalidation
- **Retry Policy**: Exponential backoff with configurable max retries and jitter

---

## Fault Tolerance

### Worker Crash Recovery
- **Startup Sweep**: `OutboxStartupRecovery` reclaims stale PROCESSING events on application startup
- **Timeout Threshold**: Events stuck > 5 minutes automatically recovered
- **SKIP LOCKED**: Recovery workers don't race each other

### Stale Ownership Detection
- **Token Mismatch**: Processor validates token before and after event publishing
- **Ownership Loss Metric**: Tracked via `outbox.ownership.loss` counter
- **Safe Abort**: Workers abort completion if token lost during processing

### Retry Strategy
- **Exponential Backoff**: Base delay configurable (default 5s)
- **Jitter Support**: Optional randomization to prevent thundering herd
- **Dead Letter**: Events exceeding max retries transition to DEAD state
- **Configurable Policy**: `RetryPolicy` component with Spring properties

---

## Cluster Safety

### Concurrent Workers
- **FOR UPDATE SKIP LOCKED**: PostgreSQL row-level locking without blocking
- **Non-Blocking Acquisition**: Multiple workers poll simultaneously without contention
- **Batch Processing**: Configurable batch size (default 50)

### Recovery Isolation
- **SKIP LOCKED in Recovery**: Multiple recovery workers don't race on stuck events
- **Single Reclaimer**: Only one worker can reclaim a specific stuck event
- **Atomic State Transition**: Recovery uses same transactional boundaries as normal processing

### Lease Expiration
- **Timeout-Based**: 5-minute default timeout for PROCESSING state
- **Automatic Reclamation**: Stuck events transition to FAILED/DEAD
- **Manual Intervention**: DEAD events require operator review

---

## Operational Resilience

### Observability
- **Counters**: Processed, failed, retried, recovered, duplicates, ownership loss
- **Gauges**: Pending, processing, failed, dead event counts
- **Timers**: Processing latency with percentiles (50th, 95th, 99th)
- **SLA Monitoring**: Configurable latency thresholds (100ms, 500ms, 1s)

### Structured Logging
- **Worker ID**: Unique identifier per application instance
- **Event ID**: Correlation across all log entries
- **Processing Token**: Tracked for ownership debugging
- **Aggregate Type/ID**: Business context in logs

### Retention Management
- **PROCESSED Cleanup**: Configurable retention (default 7 days)
- **DEAD Cleanup**: Configurable retention (default 30 days)
- **Processed Events Cleanup**: Idempotency table cleanup
- **Batch Deletion**: Safe incremental cleanup with configurable batch size

---

## Transactional Correctness

### Three-Phase Processing
1. **Acquisition Phase**: Lock events with FOR UPDATE SKIP LOCKED, generate tokens, flush
2. **Detach Phase**: Targeted detach of processed entities only
3. **Execution Phase**: Isolated REQUIRES_NEW transactions with token validation

### Dirty-Checking Prevention
- **Targeted Detach**: Only outbox events detached, not entire persistence context
- **Safe for Expansion**: Future transactional operations won't be affected
- **No Global Clear**: Avoids side effects on concurrent operations

### Token-Based Completion
- **Conditional Update**: `UPDATE ... WHERE processing_token = ?`
- **Return Value Check**: Zero rows updated indicates ownership loss
- **Safe Abort**: Worker aborts if token mismatch detected

---

## Performance Characteristics

### O(1) Lookups
- **Bidirectional Registry**: EventTypeRegistry uses dual ConcurrentHashMap
- **No Stream Scans**: Eliminated O(n) reverse lookup
- **Startup Validation**: Duplicate detection at registration time

### Batch Operations
- **Batch Acquisition**: Configurable batch size for polling
- **Batch Cleanup**: Incremental deletion with LIMIT clause
- **Efficient Locking**: SKIP LOCKED prevents worker blocking

### Connection Pooling
- **Short Transactions**: REQUIRES_NEW transactions minimize connection hold time
- **Non-Blocking Polling**: Workers don't wait on locked rows
- **Pool Efficiency**: High throughput with multiple workers

---

## Configuration

### Application Properties
```properties
# Retry Policy
outbox.retry.max-retries=5
outbox.retry.base-delay-seconds=5
outbox.retry.enable-jitter=true
outbox.retry.jitter-factor=0.2

# Cleanup
outbox.cleanup.processed-retention-days=7
outbox.cleanup.dead-retention-days=30
outbox.cleanup.batch-size=1000
```

### Scheduler Tuning
- **Polling Interval**: 1 second (fixedDelay)
- **Recovery Interval**: 60 seconds (fixedDelay)
- **Cleanup Schedule**: Daily at 2 AM, 3 AM, 4 AM (cron)

---

## Migration Path

### Database Migration
```sql
-- Add processing_token column
ALTER TABLE outbox_events ADD COLUMN processing_token UUID;

-- Add index for token lookups
CREATE INDEX idx_outbox_events_processing_token ON outbox_events(processing_token);
```

### Code Changes Required
1. Update OutboxEventEntity (processing_token field)
2. Update OutboxScheduler (pass tokens to processor)
3. Update OutboxProcessorService (validate tokens)
4. Add RetryPolicy component
5. Add OutboxMetrics component
6. Add OutboxStartupRecovery component
7. Add OutboxCleanupJob component
8. Update EventTypeRegistry (bidirectional maps)
9. Update IdempotentEventHandlerAspect (dynamic argument inspection)
10. Remove OutboxMessageContext usage

---

## Monitoring Dashboard

### Key Metrics to Monitor
- `outbox.events.pending` - Queue depth
- `outbox.events.processing` - Active processing count
- `outbox.events.failed` - Failed event count
- `outbox.events.dead` - Dead letter count
- `outbox.processing.latency` - Processing time percentiles
- `outbox.ownership.loss` - Token mismatches (indicates worker crashes)
- `outbox.duplicates.detected` - Duplicate handler executions

### Alerting Recommendations
- **Dead Events**: Alert if `outbox.events.dead` > threshold
- **Ownership Loss**: Alert if `outbox.ownership.loss` rate spikes
- **Processing Latency**: Alert if p99 > SLA threshold
- **Failed Events**: Alert if `outbox.events.failed` growth rate high

---

## Testing Strategy

### Unit Tests
- RetryPolicy calculation logic
- EventTypeRegistry bidirectional lookups
- Token validation logic
- IdempotentEventHandlerAspect argument extraction

### Integration Tests (Recommended)
- Concurrent worker correctness with Testcontainers
- SKIP LOCKED behavior verification
- Stale worker ownership loss simulation
- Recovery race condition testing
- Transaction rollback scenarios

### Load Tests
- High-throughput event processing
- Multiple worker scaling
- Database connection pool stress
- Metrics collection overhead
