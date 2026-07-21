package ru.ildar.schoolpoint.admin.event;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

public record StaffPasswordResetEvent(
        UUID eventId,
        Instant occurredAt,
        Long userId,
        String username,
        String email,
        String displayName,
        String rawPassword
) implements DomainEvent {

    public static StaffPasswordResetEvent create(Long userId, String username,
                                                  String email, String displayName,
                                                  String rawPassword, Clock clock) {
        return new StaffPasswordResetEvent(
                UUID.randomUUID(),
                clock.instant(),
                userId,
                username,
                email,
                displayName,
                rawPassword
        );
    }
}
