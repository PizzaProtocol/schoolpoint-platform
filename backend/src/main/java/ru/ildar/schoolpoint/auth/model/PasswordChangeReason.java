package ru.ildar.schoolpoint.auth.model;

/**
 * Reason why an existing password was changed.
 *
 * <p>Describes the <b>cause</b> of the change. The <b>nature</b> of the
 * operation (whether the new password is temporary and must be changed on next
 * login) is an operation attribute, not a reason — it is passed explicitly to
 * the password subsystem.
 */
public enum PasswordChangeReason {

    /**
     * The user changed their own password.
     */
    USER_CHANGE,

    /**
     * An administrator reset the password (temporary or permanent).
     */
    ADMIN_RESET,

    /**
     * The user set an initial password while activating their account.
     */
    ACTIVATION,

    /**
     * The password exceeded its allowed lifetime and the user is forced to rotate it.
     */
    PASSWORD_EXPIRED,

    /**
     * The password must be rotated as a result of a mandatory security policy.
     */
    PASSWORD_ROTATED
}
