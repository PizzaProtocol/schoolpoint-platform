package ru.ildar.schoolpoint.roleassignment.dto;

import java.util.List;

/**
 * Detailed information about a single system role.
 *
 * <p>This DTO represents the public contract for role inspection.
 * It does not expose internal entity relationships or legacy codes.
 * The {@code code} field is the stable business identifier.
 *
 * @param code        the machine-readable role code (e.g. {@code "TEACHER"})
 * @param displayName the localized display name of the role
 * @param description the localized description of the role
 * @param permissions the sorted list of permission codes granted to this role
 */
public record RoleDetailsResponse(
    String code,
    String displayName,
    String description,
    List<String> permissions
) {
}
