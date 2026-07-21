package ru.ildar.schoolpoint.onboarding.domain.event;

import org.springframework.context.ApplicationEvent;

/**
 * Domain event published when an invitation is created.
 */
public class InvitationCreatedEvent extends ApplicationEvent {

    private final Long invitationId;

    public InvitationCreatedEvent(Long invitationId) {
        super(invitationId);
        this.invitationId = invitationId;
    }

    public Long getInvitationId() {
        return invitationId;
    }
}
