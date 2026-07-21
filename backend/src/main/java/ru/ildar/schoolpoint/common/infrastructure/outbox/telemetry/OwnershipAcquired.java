package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.time.Instant;
import java.util.UUID;
import java.util.Objects;

/**
 * Published when a worker successfully acquires ownership over an event.
 * Ownership is established via processing_started_at fencing token.
 */
public record OwnershipAcquired(UUID eventId, String workerId, Instant processingStartedAt) {
    public OwnershipAcquired {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(workerId, "workerId must not be null");
        Objects.requireNonNull(processingStartedAt, "processingStartedAt must not be null");
    }
}
