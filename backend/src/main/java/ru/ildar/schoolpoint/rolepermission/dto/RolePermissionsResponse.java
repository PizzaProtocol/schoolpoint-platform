package ru.ildar.schoolpoint.rolepermission.dto;

import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;

import java.util.List;

/**
 * Response containing a role's assigned and available permissions.
 */
public record RolePermissionsResponse(
    Long roleId,
    String roleCode,
    String displayName,
    String description,
    List<PermissionResponse> assignedPermissions,
    List<PermissionResponse> availablePermissions
) {
}
