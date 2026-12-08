package ru.ildar.schoolpoint.onboarding.domain.model;

/**
 * Target role that will be assigned upon invitation acceptance.
 * 
 * <p>This is the organizational role (MembershipRole) that the invited user will receive.
 * Separated from InvitationType (TRIAL/REGISTRATION) to allow any role to be invited
 * via either trial or registration path.
 * 
 * <p>Mapped to MembershipRole:
 * - STUDENT → MembershipRole.STUDENT
 * - TEACHER → MembershipRole.TEACHER
 * - PARENT → MembershipRole.PARENT
 * - ADMIN → MembershipRole.ADMIN
 */
public enum InvitationTargetRole {
    STUDENT,
    TEACHER,
    PARENT,
    ADMIN
}
