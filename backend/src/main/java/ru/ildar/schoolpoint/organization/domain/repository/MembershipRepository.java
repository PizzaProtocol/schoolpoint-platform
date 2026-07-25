package ru.ildar.schoolpoint.organization.domain.repository;

import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;

import java.util.Optional;

/**
 * Domain repository interface for Membership aggregate.
 * 
 * <p>CRITICAL: This is a PURE domain contract with NO Spring Data dependencies.
 * Domain layer must remain independent of infrastructure concerns.
 * 
 * <p>Responsibilities:
 * - Aggregate persistence (save, load)
 * - Aggregate lifecycle management
 * - Transactional boundary enforcement
 * 
 * <p>Forbidden responsibilities:
 * - Query/pagination (belongs to QueryRepository)
 * - Business semantics (belongs to domain/policy)
 * - Analytics/reporting (belongs to query layer)
 * - Cross-organization queries (violates isolation)
 * - Hard delete (aggregate lifecycle manages removal via REMOVED state)
 * 
 * <p>Design principles:
 * - Returns aggregates, not DTOs
 * - No pagination (use QueryRepository for that)
 * - No business semantics (e.g., "findActive")
 * - No Spring Data annotations
 * - Pure domain contract
 * - Value object identifiers only (no raw UUIDs)
 * - No hard delete operations
 */
public interface MembershipRepository {

    /**
     * Save aggregate.
     * 
     * <p>Handles both insert and update.
     * Optimistic locking is enforced via version field.
     * Returns updated aggregate with potentially incremented version.
     * 
     * <p>IMPORTANT: Always use the returned aggregate after save().
     * The original aggregate may have stale version information.
     * 
     * @param membership the aggregate to save (must not be null)
     * @return saved aggregate with updated version
     * @throws OptimisticLockingConflictException if concurrent modification detected
     */
    Membership save(Membership membership);

    /**
     * Find aggregate by ID.
     * 
     * <p>Returns aggregate root with all invariants intact.
     * 
     * @throws IllegalArgumentException if id is null
     */
    Optional<Membership> findById(MembershipId id);

    /**
     * Find aggregate by user and organization.
     * 
     * <p>This is a domain query, not a business semantic.
     * The business semantic (e.g., "active") is determined by domain/policy.
     * 
     * <p>CRITICAL: This is organization-scoped query - cannot leak across organizations.
     */
    Optional<Membership> findByUserAndOrganization(UserId userId, OrganizationId organizationId);

    /**
     * Check if membership exists for user and organization.
     * 
     * <p>Used for duplicate prevention during invitation acceptance.
     * 
     * <p>CRITICAL: This is organization-scoped query - cannot leak across organizations.
     */
    boolean existsByUserAndOrganization(UserId userId, OrganizationId organizationId);
}