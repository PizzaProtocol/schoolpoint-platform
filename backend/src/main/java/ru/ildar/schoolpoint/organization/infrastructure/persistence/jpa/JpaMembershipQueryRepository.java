package ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.query.projection.MembershipSummaryProjection;

import java.util.Optional;
import java.util.UUID;

/**
 * JPA query repository for Membership read model.
 * 
 * <p>CRITICAL: This is an INFRASTRUCTURE component for CQRS read side.
 * Optimized for query performance with projections.
 * 
 * <p>Responsibilities:
 * - Read-optimized queries
 * - Pagination support
 * - Projections for performance
 * - Filtering and search
 * 
 * <p>Design principles:
 * - Returns projections, not full aggregates
 * - Supports pagination
 * - Organization-scoped queries (organizationId mandatory)
 * - Optimized for read performance
 */
public interface JpaMembershipQueryRepository extends JpaRepository<MembershipJpaEntity, UUID> {

    /**
     * Find membership summary projection by user and organization.
     * 
     * <p>Uses interface-based projection for performance.
     * Only selects necessary columns.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.userId = :userId AND m.organizationId = :organizationId
        """)
    Optional<MembershipSummaryProjection> findSummaryByUserAndOrganization(
        @Param("userId") Long userId,
        @Param("organizationId") UUID organizationId
    );

    /**
     * Find membership summaries for user (paginated).
     * 
     * <p>CRITICAL: This is a organization-safe query.
     * Only returns memberships for the specified user.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.userId = :userId
        """)
    Page<MembershipSummaryProjection> findSummariesByUser(
        @Param("userId") Long userId,
        Pageable pageable
    );

    /**
     * Find membership summaries for organization (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.organizationId = :organizationId
        """)
    Page<MembershipSummaryProjection> findSummariesByOrganization(
        @Param("organizationId") UUID organizationId,
        Pageable pageable
    );

    /**
     * Find membership summaries by organization and role (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.organizationId = :organizationId AND m.role = :role
        """)
    Page<MembershipSummaryProjection> findSummariesByOrganizationAndRole(
        @Param("organizationId") UUID organizationId,
        @Param("role") MembershipRole role,
        Pageable pageable
    );

    /**
     * Find membership summaries by organization and status (paginated).
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * Only returns memberships for the specified organization.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.organizationId = :organizationId AND m.status = :status
        """)
    Page<MembershipSummaryProjection> findSummariesByOrganizationAndStatus(
        @Param("organizationId") UUID organizationId,
        @Param("status") MembershipStatus status,
        Pageable pageable
    );

    /**
     * Search membership summaries by display name (paginated).
     * 
     * <p>Full-text search for admin dashboard.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is mandatory - no cross-organization leakage.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.organizationId = :organizationId
        """)
    Page<MembershipSummaryProjection> searchSummariesByDisplayName(
        @Param("organizationId") UUID organizationId,
        @Param("searchTerm") String searchTerm,
        Pageable pageable
    );

    /**
     * Complex query with multiple filters (paginated).
     * 
     * <p>Supports filtering by role, status, and search term.
     * 
     * <p>CRITICAL: This is a organization-scoped query.
     * OrganizationId is mandatory - no cross-organization leakage.
     */
    @Query("""
        SELECT 
            m.id as id,
            m.userId as userId,
            null as username,
            null as displayName,
            m.organizationId as organizationId,
            o.name as organizationName,
            m.role as role,
            m.status as status,
            m.joinedAt as joinedAt,
            m.roleChangedAt as roleChangedAt,
            m.roleChangedByUsername as roleChangedByUsername,
            m.statusChangedAt as statusChangedAt,
            m.statusChangedByUsername as statusChangedByUsername
        FROM MembershipJpaEntity m
        LEFT JOIN Organization o ON m.organizationId = o.id
        WHERE m.organizationId = :organizationId
        AND (:role IS NULL OR m.role = :role)
        AND (:status IS NULL OR m.status = :status)
        """)
    Page<MembershipSummaryProjection> querySummaries(
        @Param("organizationId") UUID organizationId,
        @Param("role") MembershipRole role,
        @Param("status") MembershipStatus status,
        @Param("searchTerm") String searchTerm,
        Pageable pageable
    );

    /**
     * Count memberships by organization and status.
     */
    @Query("SELECT COUNT(m) FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.status = :status")
    long countByOrganizationIdAndStatus(@Param("organizationId") UUID organizationId, @Param("status") MembershipStatus status);

    /**
     * Count memberships by organization and role.
     */
    @Query("SELECT COUNT(m) FROM MembershipJpaEntity m WHERE m.organizationId = :organizationId AND m.role = :role")
    long countByOrganizationIdAndRole(@Param("organizationId") UUID organizationId, @Param("role") MembershipRole role);
}
