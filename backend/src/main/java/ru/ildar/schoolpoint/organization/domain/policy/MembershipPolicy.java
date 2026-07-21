package ru.ildar.schoolpoint.organization.domain.policy;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.domain.repository.MembershipRepository;

import java.util.Optional;

/**
 * Domain policy for membership business rules.
 * 
 * <p>CRITICAL: Business logic belongs here, NOT in repository.
 * Repository returns aggregates, policy decides business semantics.
 * 
 * <p>Responsibilities:
 * - Business rule validation
 * - Authorization checks
 * - Lifecycle transition validation
 * - Invariant enforcement
 * 
 * <p>Design principles:
 * - Stateless
 * - Pure functions where possible
 * - No side effects
 * - Clear business semantics
 */
@Service
public class MembershipPolicy {

    private final MembershipRepository membershipRepository;

    public MembershipPolicy(MembershipRepository membershipRepository) {
        this.membershipRepository = membershipRepository;
    }

    /**
     * Check if user can access organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     * Repository returns aggregate, policy decides if access is allowed.
     * 
     * <p>Business rules:
     * - User must have membership in organization
     * - Membership must be ACTIVE
     * - Archived memberships do not grant access
     * - Suspended memberships do not grant access
     */
    public boolean canUserAccessOrganization(UserId userId, OrganizationId organizationId) {
        Optional<Membership> membership = membershipRepository.findByUserAndOrganization(userId, organizationId);
        return membership.isPresent() && membership.get().isActive();
    }

    /**
     * Check if user has specific role in organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     * Repository returns aggregate, policy decides if role matches.
     * 
     * <p>Business rules:
     * - User must have membership in organization
     * - Membership must be ACTIVE
     * - Role must match required role
     */
    public boolean hasRole(UserId userId, OrganizationId organizationId, MembershipRole requiredRole) {
        Optional<Membership> membership = membershipRepository.findByUserAndOrganization(userId, organizationId);
        return membership.isPresent() 
            && membership.get().isActive() 
            && membership.get().hasRole(requiredRole);
    }

    /**
     * Check if user is admin in organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     */
    public boolean isAdmin(UserId userId, OrganizationId organizationId) {
        return hasRole(userId, organizationId, MembershipRole.ADMIN);
    }

    /**
     * Check if user is teacher in organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     */
    public boolean isTeacher(UserId userId, OrganizationId organizationId) {
        return hasRole(userId, organizationId, MembershipRole.TEACHER);
    }

    /**
     * Check if user is student in organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     */
    public boolean isStudent(UserId userId, OrganizationId organizationId) {
        return hasRole(userId, organizationId, MembershipRole.STUDENT);
    }

    /**
     * Check if user is parent in organization.
     * 
     * <p>CRITICAL: This is a business semantic, not a repository query.
     */
    public boolean isParent(UserId userId, OrganizationId organizationId) {
        return hasRole(userId, organizationId, MembershipRole.PARENT);
    }

    /**
     * Validate that role change is allowed.
     * 
     * <p>Business rules:
     * - Cannot change role of archived membership
     * - Cannot change role to null
     * - (Additional rules can be added here)
     */
    public void validateRoleChange(Membership membership, MembershipRole newRole) {
        if (membership == null) {
            throw new IllegalArgumentException("Membership cannot be null");
        }
        if (newRole == null) {
            throw new IllegalArgumentException("New role cannot be null");
        }
        if (membership.isArchived()) {
            throw new IllegalStateException("Cannot change role of archived membership");
        }
    }

    /**
     * Validate that status transition is allowed.
     * 
     * <p>Business rules:
     * - Cannot transition to same status
     * - Cannot reactivate archived membership
     * - Cannot suspend archived membership
     * - Cannot archive archived membership
     */
    public void validateStatusTransition(Membership membership, MembershipStatus newStatus) {
        if (membership == null) {
            throw new IllegalArgumentException("Membership cannot be null");
        }
        if (newStatus == null) {
            throw new IllegalArgumentException("New status cannot be null");
        }

        MembershipStatus currentStatus = membership.getStatus();

        if (currentStatus == newStatus) {
            throw new IllegalStateException("Cannot transition to same status");
        }

        if (currentStatus == MembershipStatus.ARCHIVED) {
            throw new IllegalStateException("Cannot change status of archived membership");
        }

        if (newStatus == MembershipStatus.ARCHIVED && currentStatus == MembershipStatus.ACTIVE) {
            // Archiving active membership is allowed
            return;
        }

        if (newStatus == MembershipStatus.ARCHIVED && currentStatus == MembershipStatus.SUSPENDED) {
            // Archiving suspended membership is allowed
            return;
        }

        if (newStatus == MembershipStatus.SUSPENDED && currentStatus == MembershipStatus.ACTIVE) {
            // Suspending active membership is allowed
            return;
        }

        if (newStatus == MembershipStatus.ACTIVE && currentStatus == MembershipStatus.SUSPENDED) {
            // Reactivating suspended membership is allowed
            return;
        }

        throw new IllegalStateException(
            "Invalid status transition: " + currentStatus + " -> " + newStatus
        );
    }

    /**
     * Check if membership can be created.
     * 
     * <p>Business rules:
     * - User cannot have existing membership in organization
     * - (Additional rules can be added here)
     */
    public void validateMembershipCreation(UserId userId, OrganizationId organizationId) {
        if (userId == null) {
            throw new IllegalArgumentException("UserId cannot be null");
        }
        if (organizationId == null) {
            throw new IllegalArgumentException("OrganizationId cannot be null");
        }

        if (membershipRepository.existsByUserAndOrganization(userId, organizationId)) {
            throw new IllegalStateException(
                "User already has membership in this organization"
            );
        }
    }

    /**
     * Check if membership can be deleted.
     * 
     * <p>Business rules:
     * - Prefer soft delete (archive) over hard delete
     * - Hard delete only allowed for archived memberships
     * - (Additional rules can be added here)
     */
    public void validateMembershipDeletion(Membership membership) {
        if (membership == null) {
            throw new IllegalArgumentException("Membership cannot be null");
        }

        if (!membership.isArchived()) {
            throw new IllegalStateException(
                "Cannot delete non-archived membership. Use archive() instead."
            );
        }
    }
}
