package ru.ildar.schoolpoint.auth.policy;

/**
 * Discriminator of the password policy family applicable to a scenario.
 */
public enum PasswordPolicyType {

    /**
     * Standard policy for regular users (self-service password changes).
     */
    USER,

    /**
     * Elevated policy for privileged accounts (bootstrap/setup creation).
     */
    ADMIN
}
