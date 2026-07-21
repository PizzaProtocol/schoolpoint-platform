package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.time.Instant;
import java.util.UUID;
import java.util.Objects;

/**
 * Published when ownership is lost (e.g., due to crash or recovery).
 * Ownership is based on processing_started_at fencing token.
 */
public record OwnershipLost(UUID eventId, String workerId, Instant lostAt) {
    public OwnershipLost {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(workerId, "workerId must not be null");
        Objects.requireNonNull(lostAt, "lostAt must not be null");
    }
}
