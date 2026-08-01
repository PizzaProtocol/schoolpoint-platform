package ru.ildar.schoolpoint.auth.model;

/**
 * Result of a password-lifetime evaluation.
 */
public enum PasswordStatus {

    /**
     * The password is within its allowed lifetime.
     */
    VALID,

    /**
     * The password approaches expiration (within the warning window).
     */
    EXPIRES_SOON,

    /**
     * The password exceeded its allowed lifetime.
     */
    EXPIRED
}
