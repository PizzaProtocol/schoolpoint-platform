package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the DASHBOARD module.
 */
public final class DashboardPermissions {

    private DashboardPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        "DASHBOARD_VIEW",
        "DASHBOARD_CREATE",
        "DASHBOARD_EDIT",
        "DASHBOARD_DELETE",
        "DASHBOARD_SHARE"
    );
}
