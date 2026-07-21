package ru.ildar.schoolpoint.auth.event.outbox;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

/**
 * Payload for EMAIL_CHANGE_REQUESTED outbox event.
 * Contains minimal data required to send the confirmation email.
 */
public record EmailChangeRequestedPayload(
        UUID eventId,
        Instant occurredAt,
        Long userId,
        String currentEmail,
        String newEmail,
        String token
) implements DomainEvent {

    public static EmailChangeRequestedPayload create(
            Long userId,
            String currentEmail,
            String newEmail,
            String token,
            Clock clock
    ) {
        return new EmailChangeRequestedPayload(
                UUID.randomUUID(),
                clock.instant(),
                userId,
                currentEmail,
                newEmail,
                token
        );
    }
}
