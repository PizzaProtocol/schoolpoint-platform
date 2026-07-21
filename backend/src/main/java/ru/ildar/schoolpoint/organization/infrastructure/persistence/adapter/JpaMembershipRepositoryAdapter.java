package ru.ildar.schoolpoint.organization.infrastructure.persistence.adapter;

import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;
import ru.ildar.schoolpoint.organization.domain.repository.MembershipRepository;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa.MembershipJpaEntity;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa.SpringDataMembershipRepository;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.mapping.MembershipMapper;

import java.util.Objects;
import java.util.Optional;

/**
 * JPA repository adapter for Membership aggregate.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component, NOT a domain component.
 * Implements domain repository interface using Spring Data JPA.
 * 
 * <p>Responsibilities:
 * - Bridge between domain repository interface and Spring Data JPA
 * - Convert aggregates to entities for persistence
 * - Convert entities to aggregates for domain
 * - Handle optimistic locking
 * - Transaction management
 * 
 * <p>Forbidden responsibilities:
 * - Domain logic (belongs to Membership aggregate)
 * - Business rules (belongs to domain)
 * - Direct JPA usage in domain layer
 * - Hard delete operations (aggregate lifecycle manages removal)
 * 
 * <p>Design principles:
 * - Implements domain repository interface
 * - Delegates to Spring Data repository
 * - Uses mapper for conversions
 * - Transaction boundaries at repository level
 * - Optimistic locking via Spring Data
 * - No hard delete operations
 */
@Repository
@Transactional
public class JpaMembershipRepositoryAdapter implements MembershipRepository {

    private final SpringDataMembershipRepository springDataRepository;

    public JpaMembershipRepositoryAdapter(SpringDataMembershipRepository springDataRepository) {
        this.springDataRepository = springDataRepository;
    }

    @Override
    public Membership save(Membership membership) {
        Objects.requireNonNull(membership, "Membership cannot be null");
        try {
            MembershipJpaEntity entity = MembershipMapper.toEntity(membership);
            MembershipJpaEntity savedEntity = springDataRepository.save(entity);
            return MembershipMapper.toAggregate(savedEntity);
        } catch (ObjectOptimisticLockingFailureException ex) {
            throw new OptimisticLockingConflictException(
                "Optimistic locking conflict detected for membership: " + membership.getId(),
                ex
            );
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Membership> findById(MembershipId id) {
        Objects.requireNonNull(id, "MembershipId cannot be null");
        return springDataRepository.findById(id.value())
                .map(MembershipMapper::toAggregate);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Membership> findByUserAndOrganization(UserId userId, OrganizationId organizationId) {
        Objects.requireNonNull(userId, "UserId cannot be null");
        Objects.requireNonNull(organizationId, "OrganizationId cannot be null");
        return springDataRepository.findByUserIdAndOrganizationId(userId.value(), organizationId.value())
                .map(MembershipMapper::toAggregate);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean existsByUserAndOrganization(UserId userId, OrganizationId organizationId) {
        Objects.requireNonNull(userId, "UserId cannot be null");
        Objects.requireNonNull(organizationId, "OrganizationId cannot be null");
        return springDataRepository.existsByUserIdAndOrganizationId(userId.value(), organizationId.value());
    }
}
