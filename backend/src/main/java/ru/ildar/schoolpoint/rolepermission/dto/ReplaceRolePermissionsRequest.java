package ru.ildar.schoolpoint.rolepermission.dto;

import java.util.Set;

/**
 * Request body for replacing the full permission set of a role.
 *
 * <p>The service computes the diff against the current state and applies
 * the changes in a single transaction.
 */
public record ReplaceRolePermissionsRequest(
        Set<Long> permissionIds
) {
}
