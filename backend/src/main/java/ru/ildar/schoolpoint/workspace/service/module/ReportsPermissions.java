package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the REPORTS module.
 */
public final class ReportsPermissions {

    private ReportsPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        "REPORT_VIEW",
        "REPORT_GENERATE"
    );
}
