package ru.ildar.schoolpoint.authorization.permission.controller;

import ru.ildar.schoolpoint.authorization.permission.dto.PermissionCatalogResponse;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;

import java.util.List;

/**
 * Test data factory for permission controller tests.
 *
 * <p>Provides readable factory methods so tests describe scenarios,
 * not object construction.
 */
public final class PermissionFixtures {

    private PermissionFixtures() {
    }

    private static PermissionResponse perm(Long id, String code, String displayName,
                                           String shortDescription, String longDescription,
                                           String category, String domain,
                                           boolean assignable, boolean active,
                                           boolean deprecated, String replacement) {
        return new PermissionResponse(id, code, displayName, shortDescription,
                longDescription, category, domain, assignable, active, deprecated, replacement);
    }

    public static PermissionResponse userView() {
        return perm(1L, "USER_VIEW",
                "Просмотр пользователей",
                "Просмотр списка пользователей.",
                "Позволяет просматривать пользователей.",
                "USERS", "USERS",
                true, true, false, null);
    }

    public static PermissionResponse auditView() {
        return perm(2L, "AUDIT_VIEW",
                "Просмотр журнала аудита",
                "Просмотр журнала аудита.",
                "Позволяет просматривать журнал аудита.",
                "AUDIT", "AUDIT",
                true, true, false, null);
    }

    public static PermissionResponse workspaceAccess() {
        return perm(3L, "SYSTEM_WORKSPACE_ACCESS",
                "Доступ к рабочему пространству системного администратора",
                "Доступ к рабочему пространству.",
                "Позволяет открывать рабочее пространство.",
                "WORKSPACE", "WORKSPACE",
                false, true, false, null);
    }

    /**
     * Builds a catalog response from the given permissions.
     * Version is a fixed timestamp suitable for JSON path assertions.
     */
    public static PermissionCatalogResponse catalog(Long version, PermissionResponse... permissions) {
        return new PermissionCatalogResponse(version, List.of(permissions));
    }

    public static PermissionCatalogResponse catalog(PermissionResponse... permissions) {
        return catalog(1_700_000_000_000L, permissions);
    }

    public static PermissionCatalogResponse emptyCatalog() {
        return new PermissionCatalogResponse(0L, List.of());
    }
}
