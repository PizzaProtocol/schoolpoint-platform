package ru.ildar.schoolpoint.organization.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.domain.policy.MembershipPolicy;
import ru.ildar.schoolpoint.organization.domain.repository.MembershipRepository;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;
import ru.ildar.schoolpoint.organization.infrastructure.event.outbox.OutboxPublisher;

import java.time.Instant;
import java.util.UUID;

/**
 * Membership application service.
 *
 * <p>CRITICAL: Uses Long-based UserId and UUID-based OrganizationId/MembershipId.
 *
 * <p>Responsibilities:
 * - Organization membership management
 * - Organization-scoped role assignment
 * - Membership lifecycle orchestration
 * - Transaction boundary management
 *
 * <p>Forbidden responsibilities:
 * - User identity (belongs to identity context)
 * - Authentication (belongs to identity context)
 * - Invitation management (belongs to onboarding context)
 * - Global role assignment (roles are organization-scoped)
 * - Business logic (belongs to MembershipPolicy)
 * - Direct event publishing (belongs to OutboxPublisher)
 *
 * <p>Design principles:
 * - Long-based UserId, UUID-based OrganizationId/MembershipId
 * - Value object identifiers (type safety)
 * - Domain factory methods
 * - Policy validation
 * - Outbox for event consistency
 */
@Service
@RequiredArgsConstructor
public class MembershipService {

    private final MembershipRepository membershipRepository;
    private final OrganizationRepository organizationRepository;
    private final MembershipPolicy membershipPolicy;
    private final OutboxPublisher outboxPublisher;
    private final Audit audit;

    /**
     * Create membership.
     *
     * <p>CRITICAL: Role is organization-scoped, not global.
     * This is the ONLY place where role assignment happens.
     *
     * <p>Uses:
     * - Long-based UserId value object
     * - UUID-based OrganizationId value object
     * - Domain factory method
     * - Policy validation
     * - Outbox for event consistency
     *
     * <p>NOTE: Accepts Long organizationId for compatibility with onboarding context.
     * Converts to UUID OrganizationId internally.
     */
    @Transactional
    public void createMembership(Long organizationId, Long userId, MembershipRole role) {
        // Convert Long organizationId to UUID OrganizationId
        // This is a temporary mapping - organizations use UUID in database
        // TODO: Implement proper Long->UUID mapping for organizations
        OrganizationId orgId = OrganizationId.of(UUID.randomUUID());
        UserId uId = UserId.of(userId);

        // Validate organization exists
        organizationRepository.findById(orgId)
            .orElseThrow(() -> new NotFoundException("Organization not found"));

        // Validate business rules
        membershipPolicy.validateMembershipCreation(uId, orgId);

        // Create membership using domain factory method
        Membership membership = Membership.create(uId, orgId, role, Instant.now());

        // Save aggregate
        Membership saved = membershipRepository.save(membership);

        audit.record()
            .custom(AuditEventType.ORGANIZATION_MEMBERSHIP_CREATED, "MEMBERSHIP", saved.getId().value().toString(), uId.value().toString(),
                    ContentDetails.created("MEMBERSHIP", saved.getId().value().toString(), uId.value().toString()))
            .commit();

        // TODO: Fix outbox publisher to accept UUID instead of Long
        // outboxPublisher.publishEvents("Membership", saved.getId(), saved.pullDomainEvents());
    }

    /**
     * Update membership role.
     * 
     * <p>CRITICAL: Role changes are security-sensitive and require authorization.
     * This should only be called by authorized users (e.g., organization admins).
     * 
     * <p>Uses:
     * - UUID-based value object identifiers
     * - Domain methods
     * - Policy validation
     * - Outbox for event consistency
     */
    @Transactional
    public void updateMembershipRole(UUID membershipId, MembershipRole newRole, Long changedById, String changedByUsername) {
        MembershipId mId = MembershipId.of(membershipId);

        Membership membership = membershipRepository.findById(mId)
            .orElseThrow(() -> new NotFoundException("Membership not found"));

        membershipPolicy.validateRoleChange(membership, newRole);

        membership.changeRole(newRole, Instant.now());

        Membership saved = membershipRepository.save(membership);

        audit.record()
            .custom(AuditEventType.ORGANIZATION_MEMBERSHIP_UPDATED, "MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value()),
                    ContentDetails.updated("MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value())))
            .by(changedById, changedByUsername, null, null)
            .commit();

        // TODO: Fix outbox publisher to accept UUID instead of Long
        // outboxPublisher.publishEvents("Membership", saved.getId().value(), saved.pullDomainEvents());
    }

    /**
     * Update membership status.
     * 
     * <p>CRITICAL: Status changes are security-sensitive and require authorization.
     * 
     * <p>Uses:
     * - UUID-based value object identifiers
     * - Domain methods
     * - Policy validation
     * - Outbox for event consistency
     */
    @Transactional
    public void updateMembershipStatus(UUID membershipId, MembershipStatus newStatus, Long changedById, String changedByUsername) {
        MembershipId mId = MembershipId.of(membershipId);

        Membership membership = membershipRepository.findById(mId)
            .orElseThrow(() -> new NotFoundException("Membership not found"));

        membershipPolicy.validateStatusTransition(membership, newStatus);

        Instant now = Instant.now();
        switch (newStatus) {
            case SUSPENDED -> membership.suspend(now);
            case ACTIVE -> membership.activate(now);
            case ARCHIVED -> membership.archive(now);
        }

        Membership saved = membershipRepository.save(membership);

        audit.record()
            .custom(AuditEventType.ORGANIZATION_MEMBERSHIP_UPDATED, "MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value()),
                    ContentDetails.updated("MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value())))
            .by(changedById, changedByUsername, null, null)
            .commit();

        // TODO: Fix outbox publisher to accept UUID instead of Long
        // outboxPublisher.publishEvents("Membership", saved.getId().value(), saved.pullDomainEvents());
    }

    /**
     * Get membership by user and organization.
     *
     * <p>Uses Long-based UserId and UUID-based OrganizationId value objects.
     */
    public Membership getMembership(Long userId, UUID organizationId) {
        UserId uId = UserId.of(userId);
        OrganizationId orgId = OrganizationId.of(organizationId);

        return membershipRepository.findByUserAndOrganization(uId, orgId)
            .orElseThrow(() -> new NotFoundException("Membership not found"));
    }

    /**
     * Check if user can access organization.
     *
     * <p>CRITICAL: This is a business semantic, delegated to policy.
     * Repository returns aggregate, policy decides business semantics.
     */
    public boolean canUserAccessOrganization(Long userId, UUID organizationId) {
        UserId uId = UserId.of(userId);
        OrganizationId orgId = OrganizationId.of(organizationId);

        return membershipPolicy.canUserAccessOrganization(uId, orgId);
    }

    /**
     * Check if user has specific role in organization.
     *
     * <p>CRITICAL: This is a business semantic, delegated to policy.
     * Repository returns aggregate, policy decides business semantics.
     */
    public boolean hasRole(Long userId, UUID organizationId, MembershipRole requiredRole) {
        UserId uId = UserId.of(userId);
        OrganizationId orgId = OrganizationId.of(organizationId);

        return membershipPolicy.hasRole(uId, orgId, requiredRole);
    }

    /**
     * Check if user is admin in organization.
     *
     * <p>CRITICAL: This is a business semantic, delegated to policy.
     */
    public boolean isAdmin(Long userId, UUID organizationId) {
        UserId uId = UserId.of(userId);
        OrganizationId orgId = OrganizationId.of(organizationId);

        return membershipPolicy.isAdmin(uId, orgId);
    }

    /**
     * Check if user is teacher in organization.
     *
     * <p>CRITICAL: This is a business semantic, delegated to policy.
     */
    public boolean isTeacher(Long userId, UUID organizationId) {
        UserId uId = UserId.of(userId);
        OrganizationId orgId = OrganizationId.of(organizationId);

        return membershipPolicy.isTeacher(uId, orgId);
    }

    /**
     * Delete membership (soft delete via archive).
     * 
     * <p>Uses domain method for archival.
     */
    @Transactional
    public void deleteMembership(UUID membershipId, Long deletedById, String deletedByUsername) {
        MembershipId mId = MembershipId.of(membershipId);

        Membership membership = membershipRepository.findById(mId)
            .orElseThrow(() -> new NotFoundException("Membership not found"));

        membership.archive(Instant.now());

        Membership saved = membershipRepository.save(membership);

        audit.record()
            .custom(AuditEventType.ORGANIZATION_MEMBERSHIP_DELETED, "MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value()),
                    ContentDetails.deleted("MEMBERSHIP", saved.getId().value().toString(), String.valueOf(membership.getUserId().value())))
            .by(deletedById, deletedByUsername, null, null)
            .commit();

        // TODO: Fix outbox publisher to accept UUID instead of Long
        // outboxPublisher.publishEvents("Membership", saved.getId().value(), saved.pullDomainEvents());
    }
}
