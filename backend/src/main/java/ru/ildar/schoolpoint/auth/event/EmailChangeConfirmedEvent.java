package ru.ildar.schoolpoint.auth.event;

import org.springframework.context.ApplicationEvent;

public class EmailChangeConfirmedEvent extends ApplicationEvent {

    private final Long userId;
    private final String oldEmail;
    private final String newEmail;

    public EmailChangeConfirmedEvent(Long userId, String oldEmail, String newEmail) {
        super(userId);
        this.userId = userId;
        this.oldEmail = oldEmail;
        this.newEmail = newEmail;
    }

    public Long getUserId() {
        return userId;
    }

    public String getOldEmail() {
        return oldEmail;
    }

    public String getNewEmail() {
        return newEmail;
    }
}
