package ru.ildar.schoolpoint.user.entity;

/**
 * User lifecycle status enum.
 *
 * <p>Single source of truth for user lifecycle state.
 *
 * <ul>
 *   <li>ACTIVE - User can login and use the system normally</li>
 *   <li>PENDING_EMAIL_VERIFICATION - User registered but hasn't verified email</li>
 *   <li>BLOCKED - User blocked by moderation</li>
 *   <li>DELETED - User account deleted (soft delete; treated as non-existent)</li>
 * </ul>
 */
public enum UserStatus {
    ACTIVE("user.status.active"),
    PENDING_EMAIL_VERIFICATION("user.status.pending_email_verification"),
    BLOCKED("user.status.blocked"),
    DELETED("user.status.deleted");

    private final String translationKey;

    UserStatus(String translationKey) {
        this.translationKey = translationKey;
    }

    public String getTranslationKey() {
        return translationKey;
    }
}

