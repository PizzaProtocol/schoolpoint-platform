package ru.ildar.schoolpoint.organization.domain.repository;

import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.model.Organization;

import java.util.Optional;
import java.util.UUID;

/**
 * Domain repository interface for Organization aggregate.
 * 
 * <p>CRITICAL: This is a PURE domain contract with NO Spring Data dependencies.
 * Domain layer must remain independent of infrastructure concerns.
 * 
 * <p>Responsibilities:
 * - Aggregate persistence (save, load, delete)
 * - Aggregate lifecycle management
 * - Transactional boundary enforcement
 * 
 * <p>Design principles:
 * - Returns aggregates, not DTOs
 * - No Spring Data annotations
 * - Pure domain contract
 * - UUID-based identifiers
 */
public interface OrganizationRepository {

    /**
     * Save aggregate.
     * 
     * <p>Handles both insert and update.
     * Optimistic locking is enforced via @Version on aggregate.
     */
    Organization save(Organization organization);

    /**
     * Find aggregate by ID.
     * 
     * <p>Returns aggregate root with all invariants intact.
     */
    Optional<Organization> findById(OrganizationId id);

    /**
     * Find aggregate by UUID (infrastructure convenience method).
     * 
     * <p>Convenience method for infrastructure adapters.
     * Domain code should use findById(OrganizationId).
     */
    Optional<Organization> findById(UUID id);

    /**
     * Find default organization.
     */
    Optional<Organization> findDefault();

    /**
     * Check if default organization exists.
     */
    boolean existsDefault();

    /**
     * Returns the total number of organizations.
     */
    long count();

    /**
     * Delete aggregate by ID.
     * 
     * <p>Prefer soft delete via aggregate lifecycle.
     * This method is for hard delete only (rare, admin-only).
     */
    void deleteById(OrganizationId id);

    /**
     * Delete aggregate.
     * 
     * <p>Prefer soft delete via aggregate lifecycle.
     * This method is for hard delete only (rare, admin-only).
     */
    void delete(Organization organization);
}
