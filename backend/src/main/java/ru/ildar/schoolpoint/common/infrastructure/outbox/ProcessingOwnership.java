package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Immutable value object representing processing ownership context.
 * 
 * This context is obtained during event acquisition and must be used
 * for all subsequent state transitions to ensure lightweight fencing
 * against zombie workers.
 * 
 * Ownership is based solely on processing_started_at as the fencing token.
 */
public record ProcessingOwnership(
    UUID eventId,
    Instant processingStartedAt
) {
    
    public ProcessingOwnership {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(processingStartedAt, "processingStartedAt must not be null");
        
        // Ensure microsecond precision for PostgreSQL compatibility
        processingStartedAt = OutboxTime.truncateToMicros(processingStartedAt);
    }
    
    /**
     * Creates ownership context from an acquired event entity.
     */
    public static ProcessingOwnership fromEvent(OutboxEventEntity event) {
        return new ProcessingOwnership(
            event.getId(),
            event.getProcessingStartedAt()
        );
    }
}
