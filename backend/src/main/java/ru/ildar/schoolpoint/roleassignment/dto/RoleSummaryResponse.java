package ru.ildar.schoolpoint.roleassignment.dto;

/**
 * Lightweight role representation used in role assignment screens.
 *
 * <p>This DTO is used in {@link RoleAssignmentResponse} to represent both
 * the user's current role and the list of available roles. It carries a
 * minimal set of fields sufficient for role selection UI components.
 *
 * <p>The {@code code} field is the stable business identifier (RoleCode).
 * Frontend must use {@code code} for role selection operations, never
 * internal database IDs.
 *
 * @param code        the machine-readable role code (e.g. {@code "TEACHER"})
 * @param displayName the localized display name of the role
 * @param description the localized description of the role
 */
public record RoleSummaryResponse(
    String code,
    String displayName,
    String description
) {
}
