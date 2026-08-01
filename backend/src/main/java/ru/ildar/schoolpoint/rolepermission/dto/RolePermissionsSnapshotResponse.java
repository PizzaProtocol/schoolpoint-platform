package ru.ildar.schoolpoint.rolepermission.dto;

import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;

import java.util.List;

/**
 * Response for {@code GET /api/v1/roles/{roleCode}/permissions} and
 * the {@code PUT /api/v1/roles/{roleId}/permissions} endpoint.
 *
 * <p>Returns the role identifier and the list of currently assigned
 * permission entries. The list is sorted by category then code.
 */
public record RolePermissionsSnapshotResponse(
        Long roleId,
        String roleCode,
        String displayName,
        String description,
        List<PermissionResponse> permissions
) {
}
