package ru.ildar.schoolpoint.workspace.service;

import ru.ildar.schoolpoint.workspace.model.ApplicationModule;
import ru.ildar.schoolpoint.workspace.service.module.*;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Resolves the set of {@link ApplicationModule}s that a user has access to,
 * based on their effective permissions.
 *
 * <p>This is the single source of truth for the Permission → Module mapping.
 * Each permission belongs to exactly one module. Modules are purely
 * navigational — they do NOT participate in authorization.
 *
 * <p>Resolution algorithm: O(n) where n = number of user permissions.
 * For each permission, look up its module in a pre-built map.
 */
public final class ApplicationModuleResolver {

    private static final Map<String, ApplicationModule> PERMISSION_TO_MODULE = build();

    private ApplicationModuleResolver() {
    }

    /**
     * Resolves the set of application modules accessible to a user
     * based on their permissions.
     *
     * @param permissions the user's effective permission codes; may be null or empty
     * @return immutable set of accessible modules, never null
     */
    public static Set<ApplicationModule> resolve(Set<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return Set.of();
        }
        return permissions.stream()
            .map(PERMISSION_TO_MODULE::get)
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
    }

    /**
     * Returns the underlying permission-to-module map for testing purposes.
     */
    public static Map<String, ApplicationModule> getMapping() {
        return Map.copyOf(PERMISSION_TO_MODULE);
    }

    private static Map<String, ApplicationModule> build() {
        Map<String, ApplicationModule> map = new HashMap<>();

        register(map, ApplicationModule.DASHBOARD, DashboardPermissions.ALL);
        register(map, ApplicationModule.CONTENT_STUDIO, ContentStudioPermissions.ALL);
        register(map, ApplicationModule.ASSESSMENTS, AssessmentPermissions.ALL);
        register(map, ApplicationModule.ACADEMIC, AcademicPermissions.ALL);
        register(map, ApplicationModule.USERS, UsersPermissions.ALL);
        register(map, ApplicationModule.ORGANIZATIONS, OrganizationsPermissions.ALL);
        register(map, ApplicationModule.REFERENCE_DATA, ReferenceDataPermissions.ALL);
        register(map, ApplicationModule.GAMIFICATION, GamificationPermissions.ALL);
        register(map, ApplicationModule.AUDIT, AuditPermissions.ALL);
        register(map, ApplicationModule.REPORTS, ReportsPermissions.ALL);
        register(map, ApplicationModule.SETTINGS, SettingsPermissions.ALL);

        return Map.copyOf(map);
    }

    private static void register(
            Map<String, ApplicationModule> map,
            ApplicationModule module,
            Set<String> permissions) {
        for (String permission : permissions) {
            ApplicationModule previous = map.put(permission, module);
            if (previous != null) {
                throw new IllegalStateException(
                    "Permission " + permission + " is mapped to both " + previous + " and " + module);
            }
        }
    }
}
