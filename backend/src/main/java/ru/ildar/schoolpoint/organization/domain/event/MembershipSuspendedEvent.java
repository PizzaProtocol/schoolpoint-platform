package ru.ildar.schoolpoint.organization.domain.event;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record MembershipSuspendedEvent(
    UUID eventId,
    MembershipId membershipId,
    UserId userId,
    OrganizationId organizationId,
    Instant occurredAt
) implements ru.ildar.schoolpoint.common.domain.event.DomainEvent {

    public MembershipSuspendedEvent {
        Objects.requireNonNull(eventId, "eventId cannot be null");
        Objects.requireNonNull(membershipId, "membershipId cannot be null");
        Objects.requireNonNull(userId, "userId cannot be null");
        Objects.requireNonNull(organizationId, "organizationId cannot be null");
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
    }
}
