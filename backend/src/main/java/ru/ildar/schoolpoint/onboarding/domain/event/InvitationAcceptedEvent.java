package ru.ildar.schoolpoint.onboarding.domain.event;

import org.springframework.context.ApplicationEvent;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;

/**
 * Domain event published when an invitation is accepted.
 */
public class InvitationAcceptedEvent extends ApplicationEvent {

    private final Long invitationId;
    private final Long userId;
    private final Long organizationId;
    private final MembershipRole role;

    public InvitationAcceptedEvent(Long invitationId, Long userId, Long organizationId, MembershipRole role) {
        super(invitationId);
        this.invitationId = invitationId;
        this.userId = userId;
        this.organizationId = organizationId;
        this.role = role;
    }

    public Long getInvitationId() {
        return invitationId;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public MembershipRole getRole() {
        return role;
    }
}
