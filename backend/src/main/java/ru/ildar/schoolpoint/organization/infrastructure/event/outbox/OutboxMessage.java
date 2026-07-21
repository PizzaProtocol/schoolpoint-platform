package ru.ildar.schoolpoint.organization.infrastructure.event.outbox;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Outbox message for reliable event publishing.
 * 
 * <p>CRITICAL: This implements the outbox pattern for reliable event publishing.
 * Events are written to the outbox table in the same transaction as the aggregate.
 * A background process then publishes events to the message broker.
 * 
 * <p>This ensures:
 * - Event publishing is atomic with aggregate persistence
 * - No lost events (transactional consistency)
 * - No duplicate events (idempotent processing)
 * - Event ordering (per aggregate)
 * 
 * <p>Design principles:
 * - Written in same transaction as aggregate
 * - Processed by background job
 * - Marked as processed after successful publishing
 * - Failed events are retried
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(
    name = "outbox_messages",
    indexes = {
        @Index(name = "idx_outbox_processed", columnList = "processed"),
        @Index(name = "idx_outbox_created_at", columnList = "created_at")
    }
)
public class OutboxMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * Aggregate type (e.g., "Membership").
     */
    @Column(name = "aggregate_type", nullable = false, length = 100)
    private String aggregateType;

    /**
     * Aggregate ID.
     */
    @Column(name = "aggregate_id", nullable = false)
    private Long aggregateId;

    /**
     * Event type (e.g., "MembershipCreated").
     */
    @Column(name = "event_type", nullable = false, length = 100)
    private String eventType;

    /**
     * Event payload (JSON).
     */
    @Column(name = "payload", nullable = false, columnDefinition = "TEXT")
    private String payload;

    /**
     * Creation timestamp.
     */
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    /**
     * Processing timestamp (null if not processed).
     */
    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    /**
     * Processing status.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private OutboxStatus status = OutboxStatus.PENDING;

    /**
     * Number of processing attempts.
     */
    @Column(name = "retry_count", nullable = false)
    private Integer retryCount = 0;

    /**
     * Error message (if processing failed).
     */
    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    /**
     * Create outbox message.
     */
    public static OutboxMessage create(
        String aggregateType,
        Long aggregateId,
        String eventType,
        String payload
    ) {
        OutboxMessage message = new OutboxMessage();
        message.aggregateType = aggregateType;
        message.aggregateId = aggregateId;
        message.eventType = eventType;
        message.payload = payload;
        message.createdAt = LocalDateTime.now();
        message.status = OutboxStatus.PENDING;
        message.retryCount = 0;
        return message;
    }

    /**
     * Mark as processed.
     */
    public void markAsProcessed() {
        this.status = OutboxStatus.PROCESSED;
        this.processedAt = LocalDateTime.now();
    }

    /**
     * Mark as failed.
     */
    public void markAsFailed(String errorMessage) {
        this.status = OutboxStatus.FAILED;
        this.errorMessage = errorMessage;
        this.retryCount++;
    }

    /**
     * Increment retry count.
     */
    public void incrementRetryCount() {
        this.retryCount++;
    }
}
