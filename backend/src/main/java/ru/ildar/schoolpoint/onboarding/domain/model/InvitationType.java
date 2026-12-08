package ru.ildar.schoolpoint.onboarding.domain.model;

/**
 * Invitation type enum.
 * 
 * <p>Determines whether the invitation grants trial access or permanent registration.
 * This is the primary classification of the invitation.
 * 
 * <p>TRIAL: Grants time-limited trial access. Requires trialDurationDays.
 * <p>REGISTRATION: Grants permanent registration. No trial duration.
 */
public enum InvitationType {
    TRIAL,
    REGISTRATION
}
