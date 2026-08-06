package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the SETTINGS module.
 *
 * <p>Includes: Settings, System Health, System Admin, Access Recovery.
 */
public final class SettingsPermissions {

    private SettingsPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Settings
        "SETTINGS_VIEW",
        "SETTINGS_EDIT",

        // System Health
        "SYSTEM_HEALTH_VIEW",

        // System Admin
        "SYSTEM_ADMIN_VIEW",
        "SYSTEM_ADMIN_CREATE",
        "SYSTEM_ADMIN_EDIT",
        "SYSTEM_ADMIN_DELETE",
        "SYSTEM_ADMIN_RESEND_INVITATION",

        // Access Recovery
        "ACCESS_RECOVERY_VIEW",
        "ACCESS_RECOVERY_RESET_PASSWORD"
    );
}
