package ru.ildar.schoolpoint.organization.infrastructure.persistence.adapter;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa.JpaMembershipQueryRepository;
import ru.ildar.schoolpoint.organization.query.dto.MembershipListQuery;
import ru.ildar.schoolpoint.organization.query.projection.MembershipSummaryProjection;
import ru.ildar.schoolpoint.organization.query.repository.MembershipQueryRepository;

import java.util.Optional;

/**
 * Adapter implementation for Membership query repository.
 * 
 * <p>CRITICAL: This is the bridge between query repository interface and JPA implementation.
 * Domain layer remains pure - no Spring Data dependencies.
 * 
 * <p>Responsibilities:
 * - Map domain identifiers to Long values for JPA
 * - Map JPA results to DTOs/projections
 * - Handle pagination
 * - Transaction management (read-only)
 * 
 * <p>Design principles:
 * - Domain in first - domain types in, DTOs out
 * - Infrastructure details hidden from domain
 * - Spring Data only in infrastructure layer
 * - Read-optimized queries
 */
@Repository
@RequiredArgsConstructor
public class MembershipQueryRepositoryAdapter implements MembershipQueryRepository {

    private final JpaMembershipQueryRepository jpaRepository;

    @Override
    @Transactional(readOnly = true)
    public Optional<MembershipSummaryProjection> findSummaryByUserAndOrganization(
        UserId userId,
        OrganizationId organizationId
    ) {
        if (userId == null) {
            throw new IllegalArgumentException("UserId cannot be null");
        }
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        return jpaRepository.findSummaryByUserAndOrganization(userId.value(), organizationId.value());
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> findByUser(UserId userId, Pageable pageable) {
        if (userId == null) {
            throw new IllegalArgumentException("UserId cannot be null");
        }
        return jpaRepository.findSummariesByUser(userId.value(), pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> findByOrganization(OrganizationId organizationId, Pageable pageable) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        return jpaRepository.findSummariesByOrganization(organizationId.value(), pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> findByOrganizationAndRole(
        OrganizationId organizationId,
        MembershipRole role,
        Pageable pageable
    ) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        if (role == null) {
            throw new IllegalArgumentException("Role cannot be null");
        }
        return jpaRepository.findSummariesByOrganizationAndRole(organizationId.value(), role, pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> findByOrganizationAndStatus(
        OrganizationId organizationId,
        MembershipStatus status,
        Pageable pageable
    ) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        if (status == null) {
            throw new IllegalArgumentException("Status cannot be null");
        }
        return jpaRepository.findSummariesByOrganizationAndStatus(organizationId.value(), status, pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> query(MembershipListQuery query, Pageable pageable) {
        if (query == null) {
            throw new IllegalArgumentException("Query cannot be null");
        }
        return jpaRepository.querySummaries(
            query.organizationId().value(),
            query.role(),
            query.status(),
            query.searchTerm(),
            pageable
        );
    }

    @Override
    @Transactional(readOnly = true)
    public long countByOrganizationAndStatus(OrganizationId organizationId, MembershipStatus status) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        if (status == null) {
            throw new IllegalArgumentException("Status cannot be null");
        }
        return jpaRepository.countByOrganizationIdAndStatus(organizationId.value(), status);
    }

    @Override
    @Transactional(readOnly = true)
    public long countByOrganizationAndRole(OrganizationId organizationId, MembershipRole role) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        if (role == null) {
            throw new IllegalArgumentException("Role cannot be null");
        }
        return jpaRepository.countByOrganizationIdAndRole(organizationId.value(), role);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MembershipSummaryProjection> searchByDisplayName(
        OrganizationId organizationId,
        String searchTerm,
        Pageable pageable
    ) {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }
        if (searchTerm == null || searchTerm.isBlank()) {
            throw new IllegalArgumentException("Search term cannot be null or blank");
        }
        return jpaRepository.searchSummariesByDisplayName(organizationId.value(), searchTerm, pageable);
    }
}
