package ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

/**
 * Spring Data JPA repository for MembershipJpaEntity.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component, NOT a domain component.
 * Spring Data dependencies are isolated to infrastructure layer.
 * Works with JPA entity, NOT domain aggregate.
 * 
 * <p>Responsibilities:
 * - JPA-specific persistence operations for aggregate lifecycle
 * - Database queries for aggregate retrieval
 * - Returns JPA entities (not aggregates)
 * 
 * <p>Forbidden responsibilities:
 * - Domain logic (belongs to domain)
 * - Business semantics (belongs to domain/policy)
 * - Cross-organization queries (violates isolation)
 * - Returning domain aggregates (belongs to adapter)
 * - Query/reporting operations (belongs to QueryRepository)
 * - Analytics/listing/counting operations (belongs to QueryRepository)
 * 
 * <p>Design principles:
 * - Only Spring Data annotations here
 * - No business semantics (e.g., "findActive")
 * - Pure persistence concerns for aggregate lifecycle
 * - Used by adapter, not directly by application
 * - UUID-based identifiers
 * - Returns JPA entities only
 * - No query-model leakage (reporting, counting, filtering)
 */
public interface SpringDataMembershipRepository extends JpaRepository<MembershipJpaEntity, UUID> {

    /**
     * Find JPA entity by user and organization.
     * 
     * <p>CRITICAL: This is a organization-scoped query for aggregate retrieval.
     * Both userId and organizationId are required - no cross-organization leakage.
     * 
     * @return JPA entity (not domain aggregate)
     */
    Optional<MembershipJpaEntity> findByUserIdAndOrganizationId(Long userId, UUID organizationId);

    /**
     * Check if entity exists for user and organization.
     * 
     * <p>CRITICAL: This is a organization-scoped query for aggregate existence check.
     * Both userId and organizationId are required - no cross-organization leakage.
     */
    boolean existsByUserIdAndOrganizationId(Long userId, UUID organizationId);
}
