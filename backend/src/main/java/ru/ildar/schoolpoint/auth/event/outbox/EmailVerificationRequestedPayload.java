package ru.ildar.schoolpoint.auth.event.outbox;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

public record EmailVerificationRequestedPayload(
        UUID eventId,
        Instant occurredAt,
        Long userId,
        String email,
        String token
) implements DomainEvent {

    public static EmailVerificationRequestedPayload create(Long userId, String email, String token, Clock clock) {
        return new EmailVerificationRequestedPayload(
                UUID.randomUUID(),
                clock.instant(),
                userId,
                email,
                token
        );
    }
}
