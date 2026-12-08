package ru.ildar.schoolpoint.onboarding.domain;

public final class InvitationTokenPolicy {

    /** Regex for validating invitation tokens in path variables (hex-encoded 32 bytes). */
    public static final String REGEX = "^[0-9a-f]{64}$";

    /** Token length in characters (32 bytes hex-encoded = 64 chars). */
    public static final int LENGTH = 64;

    private InvitationTokenPolicy() {
    }
}
