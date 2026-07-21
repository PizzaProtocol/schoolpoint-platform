package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;
import java.time.Instant;
import java.util.Objects;

/**
 * Metadata for status transitions.
 *
 * <p>Contains audit information about who performed a transition and when.
 * Used by UserEntity.transitionTo() to update audit fields atomically.
 */
public record StatusMetadata(
        Long operatorId,
        String operatorUsername,
        String operatorRole,
        Instant transitionedAt
) {
    public StatusMetadata {
        Objects.requireNonNull(transitionedAt, "Transition timestamp must not be null");
    }

    public static StatusMetadata of(Long operatorId, String operatorUsername, String operatorRole, Clock clock) {
        return new StatusMetadata(operatorId, operatorUsername, operatorRole, clock.instant());
    }
}
