package ru.ildar.schoolpoint.roleassignment.dto;

import java.util.List;

/**
 * Response for the role assignment screen.
 *
 * <p>SchoolPoint supports exactly one role per user.
 * {@code currentRole} represents the user's assigned role.
 * {@code availableRoles} contains all assignable roles except the current role.
 */
public record RoleAssignmentResponse(
    UserInfo user,
    RoleSummaryResponse currentRole,
    List<RoleSummaryResponse> availableRoles
) {
    public record UserInfo(Long id, String displayName, String email, String status) {
    }
}
