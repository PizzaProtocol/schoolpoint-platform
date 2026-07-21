package ru.ildar.schoolpoint.auth.event.outbox;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

/**
 * Payload for EMAIL_CHANGE_CONFIRMED outbox event.
 * Contains minimal data required to send the confirmation success emails.
 */
public record EmailChangeConfirmedPayload(
        UUID eventId,
        Instant occurredAt,
        Long userId,
        String oldEmail,
        String newEmail
) implements DomainEvent {

    public static EmailChangeConfirmedPayload create(
            Long userId,
            String oldEmail,
            String newEmail,
            Clock clock
    ) {
        return new EmailChangeConfirmedPayload(
                UUID.randomUUID(),
                clock.instant(),
                userId,
                oldEmail,
                newEmail
        );
    }
}
