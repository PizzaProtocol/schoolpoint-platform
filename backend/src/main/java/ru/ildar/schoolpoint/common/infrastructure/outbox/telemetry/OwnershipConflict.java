package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.util.UUID;
import java.util.Objects;

/**
 * Published when a race condition or optimistic failure occurs,
 * when another node successfully intercepted the event.
 */
public record OwnershipConflict(UUID eventId, String attemptingWorkerId, String actualWorkerId) {
    public OwnershipConflict {
        Objects.requireNonNull(eventId, "eventId must not be null");
        Objects.requireNonNull(attemptingWorkerId, "attemptingWorkerId must not be null");
        Objects.requireNonNull(actualWorkerId, "actualWorkerId must not be null");
    }
}
