package ru.ildar.schoolpoint.onboarding.domain.model;

/**
 * Invitation type enum.
 * 
 * <p>CRITICAL: This determines the role that will be assigned upon acceptance.
 * Type is set by admin when creating invitation, not by user.
 * 
 * <p>Mapped to MembershipRole:
 * - TEACHER → MembershipRole.TEACHER
 * - PARENT → MembershipRole.PARENT
 * - ADMIN → MembershipRole.ADMIN
 */
public enum InvitationType {
    TEACHER,
    PARENT,
    ADMIN
}
