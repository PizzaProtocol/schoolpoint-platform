package ru.ildar.schoolpoint.systemadmin.event;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

public record SystemAdminInvitationPayload(
    UUID eventId,
    Instant occurredAt,
    Long userId,
    String username,
    String email,
    String displayName,
    String tempPassword,
    String activationToken,
    String frontendUrl
) implements DomainEvent {

    public static SystemAdminInvitationPayload create(Long userId, String username, String email,
                                                       String displayName, String tempPassword,
                                                       String activationToken,
                                                       String frontendUrl, Clock clock) {
        return new SystemAdminInvitationPayload(
            UUID.randomUUID(),
            clock.instant(),
            userId,
            username,
            email,
            displayName,
            tempPassword,
            activationToken,
            frontendUrl
        );
    }
}
