package ru.ildar.schoolpoint.organization.domain.model;

/**
 * Organization-scoped membership role enum.
 * 
 * <p>CRITICAL: These roles are scoped to organization, not global.
 * A user can have different roles in different organizations.
 * 
 * <p>Role assignment must come from:
 * - Invitation type (during onboarding)
 * - Admin action (via admin interface)
 * 
 * <p>NEVER from public API request body.
 */
public enum MembershipRole {
    MEMBER,
    STUDENT,
    TEACHER,
    PARENT,
    ADMIN
}
