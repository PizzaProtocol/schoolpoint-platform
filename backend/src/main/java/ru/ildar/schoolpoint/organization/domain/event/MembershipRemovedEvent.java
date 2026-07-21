package ru.ildar.schoolpoint.organization.domain.event;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Domain event published when a membership is permanently removed.
 *
 * <p>Permanent removal is an administrative action that deletes the membership
 * from the system entirely. Unlike archiving, this action is irreversible.
 *
 * <p>Lightweight domain event - no infrastructure coupling.
 * Uses value object identifiers and Instant for distributed system safety.
 */
public record MembershipRemovedEvent(
    UUID eventId,
    MembershipId membershipId,
    UserId userId,
    OrganizationId organizationId,
    Instant occurredAt
) implements ru.ildar.schoolpoint.common.domain.event.DomainEvent {

    public MembershipRemovedEvent {
        Objects.requireNonNull(eventId, "eventId cannot be null");
        Objects.requireNonNull(membershipId, "membershipId cannot be null");
        Objects.requireNonNull(userId, "userId cannot be null");
        Objects.requireNonNull(organizationId, "organizationId cannot be null");
        Objects.requireNonNull(occurredAt, "occurredAt cannot be null");
    }
}
