package ru.ildar.schoolpoint.common.infrastructure.outbox;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity representing an outbox event for transactional event publishing.
 *
 * <p>Anemic persistence state holder only.
 * State transitions are authoritative in the repository SQL orchestration layer via:
 * <ul>
 *   <li>FOR UPDATE SKIP LOCKED for distributed lease ownership acquisition</li>
 *   <li>Transactional UPDATE queries for state transitions</li>
 *   <li>processing_token (UUID) for ownership fencing</li>
 *   <li>lease_expires_at (TIMESTAMP) for lease timeout detection</li>
 * </ul>
 *
 * <p>Distributed lease ownership model:
 * <ul>
 *   <li>processing_token is the sole authoritative fencing token</li>
 *   <li>lease_expires_at is the authoritative lease timeout</li>
 *   <li>lease_version provides lease update fencing</li>
 *   <li>locked_by is informational metadata only</li>
 * </ul>
 *
 * <p>Observability fields (non-authoritative):
 * <ul>
 *   <li>processing_started_at is for telemetry, metrics, SLA analysis only</li>
 *   <li>processing_started_at does NOT participate in ownership validation</li>
 * </ul>
 *
 * <p>This entity does NOT contain state transition logic.
 * All state mutations must go through the repository layer to ensure:
 * <ul>
 *   <li>Correct ownership fencing via processing_token</li>
 *   <li>Transactional consistency</li>
 *   <li>Distributed coordination via SKIP LOCKED</li>
 * </ul>
 *
 * <p>Persistence Context Staleness:
 * Native SQL updates bypass Hibernate persistence context.
 * Entity instances in persistence context may become stale after native SQL operations.
 * This is acceptable given the architecture:
 * <ul>
 *   <li>Repository uses native SQL for all state transitions</li>
 *   <li>Entity is just a persistence mapper, not a domain object</li>
 *   <li>No JPA save/merge operations used for state transitions</li>
 * </ul>
 *
 * <p>Payload mapping (JSON / JSONB):
 * The {@code payload} column is a native JSON column on the database side
 * (PostgreSQL {@code jsonb} in production). Hibernate is instructed via
 * {@link JdbcTypeCode} + {@link SqlTypes#JSON} to bind the {@link String}
 * value through the JSON-aware {@code JdbcType} so that the JDBC parameter
 * type matches the column type. This avoids the regression
 * {@code "column ... is of type jsonb but expression is of type character
 * varying"} at commit time while keeping the Java-side representation as
 * a {@link String} (no domain serialization logic in the entity).
 *
 * <p>Under ddl-auto=validate (production) the existing {@code jsonb} column
 * is compatible with the {@code SqlTypes.JSON} mapping. Under
 * ddl-auto=create-drop (H2 test) Hibernate generates a {@code JSON} column
 * for the same mapping, which H2 supports natively.
 */
@Entity
@Table(name = "outbox_events")
@Access(AccessType.FIELD)
public class OutboxEventEntity {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "aggregate_type", nullable = false)
    private String aggregateType;

    @Column(name = "aggregate_id", nullable = false)
    private String aggregateId;

    @Column(name = "event_type", nullable = false)
    private String eventType;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "payload", nullable = false)
    private String payload;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private OutboxStatus status;

    @Column(name = "retry_count", nullable = false)
    private int retryCount;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "processing_started_at")
    private Instant processingStartedAt;

    @Column(name = "processed_at")
    private Instant processedAt;

    @Column(name = "next_retry_at")
    private Instant nextRetryAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "locked_by", length = 255)
    private String lockedBy;

    @Column(name = "processing_token")
    private UUID processingToken;

    @Column(name = "lease_expires_at")
    private Instant leaseExpiresAt;

    @Column(name = "lease_version")
    private Long leaseVersion;

    @Column(name = "version")
    private Long version;

    protected OutboxEventEntity() {
    }

    /**
     * Static factory for controlled repository rehydration.
     * Used by OutboxEventRepositoryImpl for JDBC row mapping.
     * This preserves repository authority over entity lifecycle.
     * 
     * <p>Constructs fully initialized entities atomically from persistence state.
     * No public mutation API is exposed - entity remains repository-controlled.
     * 
     * @param id entity identifier
     * @param aggregateType aggregate type
     * @param aggregateId aggregate identifier
     * @param eventType event type
     * @param payload event payload
     * @param status current outbox status
     * @param retryCount retry attempt count
     * @param createdAt creation timestamp
     * @param processingStartedAt processing start timestamp
     * @param processedAt processing completion timestamp
     * @param nextRetryAt next retry timestamp
     * @param errorMessage error message if failed
     * @param lockedBy worker identifier holding lock
     * @param version version field for persistence tracking
     * @return fully initialized entity from persistence state
     */
    static OutboxEventEntity rehydrate(UUID id, String aggregateType, String aggregateId, String eventType, String payload,
                                       OutboxStatus status, int retryCount, Instant createdAt, Instant processingStartedAt,
                                       Instant processedAt, Instant nextRetryAt, String errorMessage, String lockedBy,
                                       UUID processingToken, Instant leaseExpiresAt, Long leaseVersion, Long version) {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(status, "status must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");
        
        OutboxEventEntity entity = new OutboxEventEntity();
        entity.id = id;
        entity.aggregateType = aggregateType;
        entity.aggregateId = aggregateId;
        entity.eventType = eventType;
        entity.payload = payload;
        entity.status = status;
        entity.retryCount = retryCount;
        entity.createdAt = createdAt;
        entity.processingStartedAt = processingStartedAt;
        entity.processedAt = processedAt;
        entity.nextRetryAt = nextRetryAt;
        entity.errorMessage = errorMessage;
        entity.lockedBy = lockedBy;
        entity.processingToken = processingToken;
        entity.leaseExpiresAt = leaseExpiresAt;
        entity.leaseVersion = leaseVersion;
        entity.version = version;
        return entity;
    }

    public OutboxEventEntity(UUID id, String aggregateType, String aggregateId, String eventType, String payload, Instant createdAt) {
        this.id = Objects.requireNonNull(id, "id must not be null");
        this.aggregateType = Objects.requireNonNull(aggregateType, "aggregateType must not be null");
        this.aggregateId = Objects.requireNonNull(aggregateId, "aggregateId must not be null");
        this.eventType = Objects.requireNonNull(eventType, "eventType must not be null");
        this.payload = Objects.requireNonNull(payload, "payload must not be null");
        
        if (aggregateType.isBlank()) {
            throw new IllegalArgumentException("aggregateType must not be blank");
        }
        if (aggregateId.isBlank()) {
            throw new IllegalArgumentException("aggregateId must not be blank");
        }
        if (eventType.isBlank()) {
            throw new IllegalArgumentException("eventType must not be blank");
        }
        
        this.status = OutboxStatus.PENDING;
        this.retryCount = 0;
        this.createdAt = OutboxTime.truncateToMicros(Objects.requireNonNull(createdAt, "createdAt must not be null"));
        this.leaseVersion = 0L;
        this.version = 0L;
    }

    // Getters
    public UUID getId() { return id; }
    public String getAggregateType() { return aggregateType; }
    public String getAggregateId() { return aggregateId; }
    public String getEventType() { return eventType; }
    public String getPayload() { return payload; }
    public OutboxStatus getStatus() { return status; }
    public int getRetryCount() { return retryCount; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getProcessingStartedAt() { return processingStartedAt; }
    public Instant getProcessedAt() { return processedAt; }
    public Instant getNextRetryAt() { return nextRetryAt; }
    public String getErrorMessage() { return errorMessage; }
    public String getLockedBy() { return lockedBy; }
    public UUID getProcessingToken() { return processingToken; }
    public Instant getLeaseExpiresAt() { return leaseExpiresAt; }
    public Long getLeaseVersion() { return leaseVersion; }
    public Long getVersion() { return version; }

    // Lightweight helper predicates

    public boolean isPending() {
        return status == OutboxStatus.PENDING;
    }

    public boolean isProcessing() {
        return status == OutboxStatus.PROCESSING;
    }

    public boolean isProcessed() {
        return status == OutboxStatus.PROCESSED;
    }

    public boolean isFailed() {
        return status == OutboxStatus.FAILED;
    }

    public boolean isDead() {
        return status == OutboxStatus.DEAD;
    }
}
