package ru.ildar.schoolpoint.organization.domain.event;

import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event published when a membership role is changed.
 */
public record MembershipRoleChangedEvent(
    UUID eventId,
    Long membershipId,
    Long userId,
    Long organizationId,
    MembershipRole oldRole,
    MembershipRole newRole,
    Long changedById,
    String changedByUsername,
    Instant occurredAt
) implements ru.ildar.schoolpoint.common.domain.event.DomainEvent {
}
