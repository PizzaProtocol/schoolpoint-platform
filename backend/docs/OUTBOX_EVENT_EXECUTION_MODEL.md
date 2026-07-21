# Outbox Event Execution Model

## Overview

This document defines the execution semantics for outbox events, including delivery guarantees, execution guarantees, ordering guarantees, and the interaction between the outbox system and Spring's event publishing mechanism.

---

## Event Publishing Model

### Transactional Outbox Pattern

Events are persisted to the `outbox_events` table within the same transaction as the domain state change. This ensures:

- **Atomicity**: Event creation and domain state change succeed or fail together
- **Consistency**: Events are never lost if the transaction commits
- **Durability**: Events persist even if the application crashes immediately after commit

### Event Flow

1. **Domain Transaction**: Business logic modifies domain state
2. **Outbox Persistence**: Event is written to `outbox_events` table (same transaction)
3. **Transaction Commit**: Both domain state and event are persisted atomically
4. **Scheduler Acquisition**: OutboxScheduler acquires lease via DB-coordinated UPDATE
5. **Event Execution**: OutboxProcessorService deserializes and publishes event
6. **Handler Execution**: Spring ApplicationEventPublisher invokes @EventListener methods
7. **Completion**: Event marked as PROCESSED via conditional UPDATE

---

## Event Delivery Guarantees

### At-Least-Once Delivery

The outbox system provides **at-least-once** delivery guarantees:

- **Guarantee**: Every persisted event will eventually be delivered to handlers
- **Mechanism**: Retry policy with exponential backoff ensures eventual delivery
- **Duplicates**: Handlers may receive the same event multiple times (idempotency required)

### Exactly-Once Processing

The system provides **exactly-once processing** through idempotent handlers:

- **Idempotency Storage**: `processed_events` table tracks event completion
- **Duplicate Detection**: IdempotentEventHandlerAspect prevents duplicate handler execution
- **Idempotent Handlers**: Business logic must handle duplicate event processing gracefully

### No Lost Events

Events are never lost due to:

- **Transactional Persistence**: Events are persisted before transaction commit
- **Retry Policy**: Failed events are retried with exponential backoff
- **Dead-Letter Queue**: Events exceeding max retries are preserved for manual inspection
- **Recovery Mechanism**: Stale leases are reclaimed by recovery workers

---

## Execution Guarantees

### Transactional Boundaries

**Outbox Persistence**:
- Occurs within the domain transaction
- Same transaction as domain state change
- Atomic with domain state

**Event Processing**:
- Each event processed in REQUIRES_NEW transaction
- Isolated from other event processing
- Failure does not affect other events

**Handler Execution**:
- Handlers execute within the event processing transaction
- Handler failures trigger event retry
- Handler success marks event as PROCESSED

### Thread Pool Model

**Scheduler Thread**:
- Single scheduler thread per application instance
- Polls for events at configurable intervals
- Acquires leases via DB-coordinated UPDATE

**Processing Threads**:
- Each event processed in isolated transaction
- Spring's transaction management handles thread context
- No explicit thread pool for event processing

**Handler Execution**:
- Handlers execute synchronously on the calling thread
- No async handler execution by default
- Handlers must complete within lease duration (5 minutes)

### Executor Isolation

**Current Model**:
- No explicit executor isolation
- All handlers execute on the same thread pool as event processing
- Blocking handlers can affect overall throughput

**Recommendations**:
- Keep handlers lightweight and fast
- Offload long-running work to background jobs
- Use async messaging for heavy processing

### Timeout Policy

**Lease Duration**: 5 minutes

**Handler Timeout**:
- Handlers exceeding lease duration risk ownership loss
- Stale handlers cannot complete or fail events
- Recovery worker reclaims lease after expiration

**Downstream Timeouts**:
- Handlers should implement their own timeout policies
- Use circuit breakers for external service calls
- Fail fast on timeout to allow retry

---

## Listener Retry Semantics

### Handler Failure Handling

**Retryable Failures**:
- Network timeouts
- Temporary downstream unavailability
- Transient infrastructure failures
- RetryPolicy applies exponential backoff with jitter

**Non-Retryable Failures (Poison Events)**:
- Deserialization failures
- Schema validation failures
- Invalid payload structure
- Immediate transition to DEAD (dead-letter queue)

### Retry Policy

**Exponential Backoff**:
- Base delay: 5 seconds
- Exponential factor: 2^n
- Jitter: ±20% (configurable)
- Max retries: 5 (configurable)

**Dead-Letter Transition**:
- Events exceeding max retries transition to DEAD
- DEAD events are preserved for manual inspection
- DEAD events are not automatically retried

---

## Ordering Guarantees

### Per-Aggregate Ordering

**Guarantee**: Events for the same aggregate are processed in creation order

**Mechanism**:
- Events are ordered by `created_at` timestamp
- Scheduler acquires events in creation order
- Processing respects this ordering

**Cross-Aggregate Ordering**:
- No ordering guarantees across different aggregates
- Events from different aggregates may be processed concurrently
- Ordering is best-effort based on creation timestamp

### Event Sequence

**Within Transaction**:
- Events created in the same transaction have the same `created_at`
- Ordering within same transaction is not guaranteed
- If ordering is required, use explicit sequence numbers

---

## Sync vs Async Listeners

### Current Model

**Synchronous Execution**:
- All @EventListener methods execute synchronously
- Handler execution blocks event processing
- Transaction boundary includes handler execution

**Async Execution**:
- Not currently supported
- Would require @Async annotation on listeners
- Would break transactional guarantees

### Recommendations

**Use Synchronous Handlers**:
- For critical business logic
- When transactional consistency is required
- For idempotent operations

**Use Background Jobs**:
- For long-running operations
- When async processing is acceptable
- For external system integration

---

## Event Handler Requirements

### Idempotency

**Required**: All event handlers must be idempotent

**Implementation**:
- Check if operation already performed
- Use unique identifiers for side effects
- Make operations safe to retry

**Example**:
```java
@EventListener
public void handleMembershipCreated(MembershipCreatedEvent event) {
    // Check if membership already exists
    if (membershipRepository.existsById(event.membershipId())) {
        return; // Already processed
    }
    // Create membership
    membershipRepository.save(new Membership(event.membershipId()));
}
```

### Timeout Handling

**Required**: Handlers must complete within lease duration (5 minutes)

**Implementation**:
- Implement timeout policies for external calls
- Use circuit breakers for downstream services
- Fail fast on timeout to allow retry

### Error Handling

**Required**: Handlers must handle errors appropriately

**Implementation**:
- Log errors with sufficient context
- Throw exceptions for retryable failures
- Use non-retryable exceptions for poison events

---

## Monitoring and Observability

### Key Metrics

**Event Flow**:
- `outbox.events.processed` - Successfully processed events
- `outbox.events.failed` - Failed events
- `outbox.events.retried` - Retry attempts
- `outbox.events.recovered` - Stale lease recoveries

**Ownership**:
- `outbox.ownership.loss` - Token mismatches
- `outbox.lease.acquired` - Lease acquisitions
- `outbox.lease.lost` - Lease losses

**Performance**:
- `outbox.processing.latency` - Handler processing time (p50, p95, p99)
- `outbox.lease.acquisition.latency` - Lease acquisition time
- `outbox.throughput.per_second` - Events processed per second

**Queue Health**:
- `outbox.events.pending` - Pending event count
- `outbox.queue.oldest_pending_age_seconds` - Age of oldest pending event
- `outbox.events.stuck` - Stuck event count

### Structured Logging

**Lease Acquisition**:
- Worker ID
- Batch size
- Lease count acquired

**Lease Loss**:
- Event ID
- Expected token
- Actual token
- Worker ID

**Stale Recovery**:
- Event ID
- Stale worker ID
- Recovery worker ID

**Handler Execution**:
- Event ID
- Event type
- Handler class
- Processing duration
- Success/failure

---

## Failure Modes

### Handler Exceeds Lease Duration

**Behavior**:
- Lease expires (5 minutes)
- Recovery worker reclaims lease
- Handler completes → ownership loss
- Event may be duplicated

**Mitigation**:
- Keep handlers fast (< 30 seconds target)
- Monitor handler latency metrics
- Implement handler timeouts

### Handler Crashes

**Behavior**:
- Transaction rolls back
- Event remains in PROCESSING
- Recovery worker reclaims lease
- Event retried

**Mitigation**:
- Idempotent handlers handle duplicates
- Retry policy ensures eventual delivery
- Monitor crash rates

### Network Partition

**Behavior**:
- Handlers cannot complete
- Lease expires
- Recovery worker reclaims
- Event retried

**Mitigation**:
- Retry policy handles transient failures
- Circuit breakers prevent cascading failures
- Monitor network partition metrics

### Database Unavailability

**Behavior**:
- Outbox persistence fails
- Domain transaction rolls back
- No event persisted

**Mitigation**:
- Domain state not lost (transaction rollback)
- Retry on next attempt
- Monitor database availability

---

## Configuration

### Lease Configuration

```properties
outbox.lease.duration-minutes=5
```

### Retry Policy Configuration

```properties
outbox.retry.max-retries=5
outbox.retry.base-delay-seconds=5
outbox.retry.enable-jitter=true
outbox.retry.jitter-factor=0.2
```

### Load Control Configuration

```properties
outbox.load-control.max-concurrent-processing=10
outbox.load-control.max-batch-size=50
outbox.load-control.min-batch-size=10
outbox.load-control.base-poll-interval-ms=1000
outbox.load-control.high-queue-threshold=1000
outbox.load-control.critical-queue-threshold=5000
```

### Cleanup Configuration

```properties
outbox.cleanup.processed-retention-days=7
outbox.cleanup.dead-retention-days=30
outbox.cleanup.processed-events-retention-days=7
```

---

## Summary

The outbox event execution model provides:

- **At-least-once delivery** with retry policy
- **Exactly-once processing** through idempotent handlers
- **No lost events** through transactional persistence
- **Per-aggregate ordering** through creation timestamp ordering
- **Cluster-safe execution** through lease-based ownership
- **Observable execution** through comprehensive metrics
- **Configurable behavior** through Spring properties

The system is designed for high-load, distributed environments with strict correctness guarantees.
