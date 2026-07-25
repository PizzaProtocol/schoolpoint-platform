package ru.ildar.schoolpoint.organization.query.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.query.dto.MembershipListQuery;
import ru.ildar.schoolpoint.organization.query.projection.MembershipSummaryProjection;

import java.util.List;
import java.util.Optional;

/**
 * Query repository for Membership read model.
 * 
 * <p>CRITICAL: This is a CQRS read-side repository, separate from aggregate repository.
 * 
 * <p>Responsibilities:
 * - Query/pagination
 * - Filtering and search
 * - Projections and DTOs
 * - Analytics and reporting
 * 
 * <p>Forbidden responsibilities:
 * - Aggregate persistence (belongs to domain repository)
 * - Aggregate lifecycle (belongs to domain)
 * - Business logic (belongs to domain/policy)
 * 
 * <p>Design principles:
 * - Returns DTOs/projections, not aggregates
 * - Supports pagination (Page/Slice)
 * - Supports filtering and search
 * - Optimized for read performance
 * - Can use Spring Data (infrastructure concern)
 */
public interface MembershipQueryRepository {

    /**
     * Find membership summary by user and organization.
     * 
     * <p>Returns projection, not full aggregate.
     * Optimized for read performance.
     */
    Optional<MembershipSummaryProjection> findSummaryByUserAndOrganization(
        UserId userId, 
        OrganizationId organizationId
    );

    /**
     * Find all memberships for a user (paginated).
     * 
     * <p>CRITICAL: This is a organization-safe query.
     * Only returns memberships for the specified user.
     * No cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> findByUser(UserId userId, Pageable pageable);

    /**
     * Find all memberships for an organization (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     * No cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> findByOrganization(OrganizationId organizationId, Pageable pageable);

    /**
     * Find memberships by organization and role (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     * No cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> findByOrganizationAndRole(
        OrganizationId organizationId,
        MembershipRole role,
        Pageable pageable
    );

    /**
     * Find memberships by organization and status (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     * No cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> findByOrganizationAndStatus(
        OrganizationId organizationId,
        MembershipStatus status,
        Pageable pageable
    );

    /**
     * Complex query with multiple filters (paginated).
     * 
     * <p>Supports filtering by role, status, and search term.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is mandatory - no cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> query(MembershipListQuery query, Pageable pageable);

    /**
     * Count memberships by organization and status.
     * 
     * <p>Optimized count query for dashboard metrics.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only counts memberships for the specified organization.
     */
    long countByOrganizationAndStatus(OrganizationId organizationId, MembershipStatus status);

    /**
     * Count memberships by organization and role.
     * 
     * <p>Optimized count query for dashboard metrics.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only counts memberships for the specified organization.
     */
    long countByOrganizationAndRole(OrganizationId organizationId, MembershipRole role);

    /**
     * Search memberships by display name (paginated).
     * 
     * <p>Full-text search for admin dashboard.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is mandatory - no cross-organization leakage possible.
     */
    Page<MembershipSummaryProjection> searchByDisplayName(
        OrganizationId organizationId,
        String searchTerm,
        Pageable pageable
    );
}
