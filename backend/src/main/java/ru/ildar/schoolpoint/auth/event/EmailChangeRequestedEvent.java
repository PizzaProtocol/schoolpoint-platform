package ru.ildar.schoolpoint.auth.event;

import org.springframework.context.ApplicationEvent;

public class EmailChangeRequestedEvent extends ApplicationEvent {

    private final Long userId;
    private final String currentEmail;
    private final String newEmail;
    private final String verificationToken;

    public EmailChangeRequestedEvent(Object source, Long userId, String currentEmail, String newEmail, String verificationToken) {
        super(source);
        this.userId = userId;
        this.currentEmail = currentEmail;
        this.newEmail = newEmail;
        this.verificationToken = verificationToken;
    }

    public Long getUserId() {
        return userId;
    }

    public String getCurrentEmail() {
        return currentEmail;
    }

    public String getNewEmail() {
        return newEmail;
    }

    public String getVerificationToken() {
        return verificationToken;
    }
}
