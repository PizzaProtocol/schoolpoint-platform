package ru.ildar.schoolpoint.auth.event.outbox;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

/**
 * Payload for EMAIL_CHANGE_COMPLETED outbox event.
 * Contains minimal data required for audit logging and metrics.
 */
public record EmailChangeCompletedPayload(
        UUID eventId,
        Instant occurredAt,
        Long userId,
        String oldEmail,
        String newEmail
) implements DomainEvent {

    public static EmailChangeCompletedPayload create(
            Long userId,
            String oldEmail,
            String newEmail,
            Clock clock
    ) {
        return new EmailChangeCompletedPayload(
                UUID.randomUUID(),
                clock.instant(),
                userId,
                oldEmail,
                newEmail
        );
    }
}
