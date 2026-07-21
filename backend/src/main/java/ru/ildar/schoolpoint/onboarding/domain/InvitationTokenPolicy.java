package ru.ildar.schoolpoint.onboarding.domain;

public final class InvitationTokenPolicy {

    /** Regex for validating invitation tokens in path variables. */
    public static final String REGEX = "^[A-Za-z0-9]{32}$";

    /** Token length used during generation. */
    public static final int LENGTH = 32;

    private InvitationTokenPolicy() {
    }
}