package ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;

import java.util.Optional;
import java.util.UUID;

/**
 * JPA repository for Membership aggregate.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component, NOT a domain component.
 * Spring Data dependencies are isolated to infrastructure layer.
 * 
 * <p>Responsibilities:
 * - JPA-specific persistence operations
 * - Database queries
 * - Mapping between domain and persistence
 * 
 * <p>Forbidden responsibilities:
 * - Business logic (belongs to domain)
 * - Business semantics (belongs to domain/policy)
 * - Cross-organization queries (violates isolation)
 * 
 * <p>Design principles:
 * - Only Spring Data annotations here
 * - No business semantics (e.g., "findActive")
 * - Pure persistence concerns
 * - Used by adapter, not directly by application
 * - UUID-based identifiers
 */
public interface JpaMembershipRepository extends JpaRepository<MembershipJpaEntity, UUID> {

    /**
     * Find membership by user and organization.
     *
     * <p>CRITICAL: This is a organization-scoped query.
     * Both userId and organizationId are required - no cross-organization leakage.
     */
    @Query("SELECT m FROM MembershipJpaEntity m WHERE m.userId = :userId AND m.organizationId = :organizationId")
    Optional<MembershipJpaEntity> findByUserAndOrganization(
        @Param("userId") Long userId,
        @Param("organizationId") UUID organizationId
    );

    /**
     * Check if membership exists for user and organization.
     *
     * <p>CRITICAL: This is a organization-scoped query.
     * Both userId and organizationId are required - no cross-organization leakage.
     */
    @Query("SELECT CASE WHEN COUNT(m) > 0 THEN true ELSE false END FROM MembershipJpaEntity m WHERE m.userId = :userId AND m.organizationId = :organizationId")
    boolean existsByUserAndOrganization(
        @Param("userId") Long userId,
        @Param("organizationId") UUID organizationId
    );

    /**
     * Find membership by status.
     *
     * <p>CRITICAL: This is NOT a business semantic query.
     * Status is a persistence concern here.
     * Business semantics (e.g., "active") are determined by domain/policy.
     */
    @Query("SELECT m FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.status = :status")
    java.util.List<MembershipJpaEntity> findByOrganizationAndStatus(
        @Param("organizationId") UUID organizationId,
        @Param("status") MembershipStatus status
    );

    /**
     * Find membership by role.
     *
     * <p>CRITICAL: This is NOT a business semantic query.
     * Role is a persistence concern here.
     * Business semantics are determined by domain/policy.
     */
    @Query("SELECT m FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.role = :role")
    java.util.List<MembershipJpaEntity> findByOrganizationAndRole(
        @Param("organizationId") UUID organizationId,
        @Param("role") MembershipRole role
    );

    /**
     * Count memberships by organization and status.
     *
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is required - no cross-organization leakage.
     */
    @Query("SELECT COUNT(m) FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.status = :status")
    long countByOrganizationAndStatus(
        @Param("organizationId") UUID organizationId,
        @Param("status") MembershipStatus status
    );

    /**
     * Count memberships by organization and role.
     *
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is required - no cross-organization leakage.
     */
    @Query("SELECT COUNT(m) FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.role = :role")
    long countByOrganizationAndRole(
        @Param("organizationId") UUID organizationId,
        @Param("role") MembershipRole role
    );
}
