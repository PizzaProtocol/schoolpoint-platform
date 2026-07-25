package ru.ildar.schoolpoint.organization.query.dto;

import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;

/**
 * Query DTO for membership list filtering.
 * 
 * <p>CRITICAL: This is a read-side DTO, not a domain command.
 * Used for filtering and searching in admin dashboard.
 * 
 * <p>Organization Safety:
 * - OrganizationId is mandatory - no cross-organization leakage possible
 * - All filters are scoped to organization
 */
public record MembershipListQuery(
    OrganizationId organizationId,
    MembershipRole role,
    MembershipStatus status,
    String searchTerm
) {
    public MembershipListQuery {
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId is mandatory for organization safety");
        }
    }

    public static MembershipListQuery of(OrganizationId organizationId) {
        return new MembershipListQuery(organizationId, null, null, null);
    }

    public MembershipListQuery withRole(MembershipRole role) {
        return new MembershipListQuery(organizationId, role, status, searchTerm);
    }

    public MembershipListQuery withStatus(MembershipStatus status) {
        return new MembershipListQuery(organizationId, role, status, searchTerm);
    }

    public MembershipListQuery withSearchTerm(String searchTerm) {
        return new MembershipListQuery(organizationId, role, status, searchTerm);
    }
}
