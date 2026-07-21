package ru.ildar.schoolpoint.organization.infrastructure.persistence.mapping;

import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa.MembershipJpaEntity;

import java.time.Instant;
import java.util.Objects;

/**
 * Mapper between Membership aggregate and MembershipJpaEntity.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component, NOT a domain component.
 * Handles conversion between domain model and persistence model.
 * 
 * <p>Responsibilities:
 * - Convert aggregate to entity for persistence
 * - Convert entity to aggregate for domain reconstruction
 * - Use Membership.restore() for reconstruction
 * 
 * <p>Forbidden responsibilities:
 * - Domain logic (belongs to Membership aggregate)
 * - Business rules (belongs to domain)
 * - Validation (belongs to domain)
 * 
 * <p>Design principles:
 * - Explicit mapping code (no framework magic)
 * - No reflection (explicit conversions)
 * - No AutoMapper/MapStruct (manual mapping for clarity)
 * - Uses domain factory methods
 * - Simple and straightforward
 */
public class MembershipMapper {

    /**
     * Convert aggregate to JPA entity.
     * 
     * <p>Used for persistence (save/update operations).
     * Uses constructor to reduce mutability.
     * 
     * @param aggregate the domain aggregate (must not be null)
     * @return JPA entity representation
     * @throws IllegalArgumentException if aggregate is null
     */
    public static MembershipJpaEntity toEntity(Membership aggregate) {
        Objects.requireNonNull(aggregate, "Aggregate cannot be null");

        return new MembershipJpaEntity(
            aggregate.getId().value(),
            aggregate.getVersion(),
            aggregate.getUserId().value(),
            aggregate.getOrganizationId().value(),
            aggregate.getRole(),
            aggregate.getStatus(),
            aggregate.getJoinedAt(),
            null, // roleChangedAt
            null, // roleChangedByUsername
            null, // statusChangedAt
            null  // statusChangedByUsername
        );
    }

    /**
     * Convert JPA entity to aggregate.
     * 
     * <p>Used for domain reconstruction (load operations).
     * Uses Membership.restore() factory method.
     * 
     * @param entity the JPA entity (must not be null)
     * @return domain aggregate
     * @throws IllegalArgumentException if entity is null
     */
    public static Membership toAggregate(MembershipJpaEntity entity) {
        Objects.requireNonNull(entity, "Entity cannot be null");

        MembershipId id = MembershipId.of(entity.getId());
        UserId userId = UserId.of(entity.getUserId());
        OrganizationId organizationId = OrganizationId.of(entity.getOrganizationId());
        MembershipRole role = entity.getRole();
        MembershipStatus status = entity.getStatus();
        Instant joinedAt = entity.getJoinedAt();
        long version = entity.getVersion() != null ? entity.getVersion() : 0L;

        return Membership.restore(id, userId, organizationId, role, status, joinedAt, version);
    }

    /**
     * Private constructor - utility class.
     */
    private MembershipMapper() {
        throw new UnsupportedOperationException("Utility class cannot be instantiated");
    }
}
