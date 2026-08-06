package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the USERS module.
 *
 * <p>Includes: Users, Roles, Permissions, Profiles, Memberships,
 * Invitations, Onboarding, Delegation Rules, Approval Requests.
 */
public final class UsersPermissions {

    private UsersPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // User
        "USER_VIEW",
        "USER_CREATE",
        "USER_EDIT",
        "USER_DELETE",
        "USER_ACTIVATE",
        "USER_DEACTIVATE",
        "USER_RESET_PASSWORD",
        "USER_FORCE_LOGOUT",
        "USER_EMAIL_VERIFY",

        // Role
        "ROLE_VIEW",
        "ROLE_CREATE",
        "ROLE_EDIT",
        "ROLE_DELETE",
        "ROLE_ASSIGN",
        "ROLE_ASSIGN_PERMISSION",

        // Permission
        "PERMISSION_VIEW",
        "PERMISSION_CREATE",
        "PERMISSION_EDIT",
        "PERMISSION_DELETE",
        "PERMISSION_GRANT",
        "PERMISSION_REVOKE",

        // Profiles
        "TEACHER_PROFILE_VIEW",
        "TEACHER_PROFILE_EDIT",
        "STUDENT_PROFILE_VIEW",
        "STUDENT_PROFILE_EDIT",
        "PARENT_PROFILE_VIEW",
        "PARENT_PROFILE_EDIT",

        // Membership
        "MEMBERSHIP_VIEW",
        "MEMBERSHIP_CREATE",
        "MEMBERSHIP_EDIT",
        "MEMBERSHIP_DELETE",

        // Invitation
        "INVITATION_VIEW",
        "INVITATION_CREATE",
        "INVITATION_REVOKE",

        // Onboarding
        "ONBOARDING_VIEW",
        "ONBOARDING_ANSWER",

        // Delegation Rule
        "DELEGATION_RULE_VIEW",
        "DELEGATION_RULE_CREATE",
        "DELEGATION_RULE_EDIT",
        "DELEGATION_RULE_DELETE",

        // Approval Request
        "APPROVAL_REQUEST_CREATE",
        "APPROVAL_REQUEST_VIEW_OWN",
        "APPROVAL_REQUEST_VIEW_ALL",
        "APPROVAL_REQUEST_REVIEW",
        "APPROVAL_REQUEST_APPROVE",
        "APPROVAL_REQUEST_REJECT",
        "APPROVAL_REQUEST_CANCEL",
        "APPROVAL_REQUEST_EXECUTE"
    );
}
