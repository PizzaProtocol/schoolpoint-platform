package ru.ildar.schoolpoint.identity.domain.event;

import org.springframework.context.ApplicationEvent;

/**
 * Domain event published when a user is registered.
 */
public class UserRegisteredEvent extends ApplicationEvent {

    private final Long userId;

    public UserRegisteredEvent(Long userId) {
        super(userId);
        this.userId = userId;
    }

    public Long getUserId() {
        return userId;
    }
}
