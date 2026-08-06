package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the AUDIT module.
 */
public final class AuditPermissions {

    private AuditPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        "AUDIT_VIEW",
        "AUDIT_EXPORT"
    );
}
