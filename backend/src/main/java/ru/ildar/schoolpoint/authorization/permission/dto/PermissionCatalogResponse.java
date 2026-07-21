package ru.ildar.schoolpoint.authorization.permission.dto;

import java.util.List;

/**
 * Wire format for {@code GET /api/v1/permissions}.
 *
 * <p>This endpoint is the single source of permission metadata for the
 * whole system. The {@code version} field is the catalog version —
 * clients can use it for cache invalidation.
 */
public record PermissionCatalogResponse(
        long version,
        List<PermissionResponse> permissions
) {
}
