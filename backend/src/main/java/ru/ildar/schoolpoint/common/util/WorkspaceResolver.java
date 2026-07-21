package ru.ildar.schoolpoint.common.util;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Resolves accessible workspaces from a user's effective permission set.
 *
 * <p><b>Deprecated:</b> Use {@link
 * ru.ildar.schoolpoint.workspace.service.WorkspacePolicy} instead.
 * Workspace access is now determined by role, not by permissions.
 *
 * <p>Each workspace is gated by a dedicated *_WORKSPACE permission so that
 * workspace access is completely independent of business permissions
 * (TOPIC_VIEW, GRADE_VIEW_SELF, etc.).
 *
 * @deprecated since workspace resolution has been moved to {@code WorkspacePolicy}
 */
@Deprecated(forRemoval = true)
public final class WorkspaceResolver {

    private static final String SYSTEM_WORKSPACE_ACCESS  = "SYSTEM_WORKSPACE_ACCESS";
    private static final String ADMIN_WORKSPACE_ACCESS   = "ADMIN_WORKSPACE_ACCESS";
    private static final String CONTENT_WORKSPACE_ACCESS = "CONTENT_WORKSPACE_ACCESS";
    private static final String TEACHER_WORKSPACE_ACCESS = "TEACHER_WORKSPACE_ACCESS";
    private static final String STUDENT_WORKSPACE_ACCESS = "STUDENT_WORKSPACE_ACCESS";
    private static final String PARENT_WORKSPACE_ACCESS  = "PARENT_WORKSPACE_ACCESS";

    private WorkspaceResolver() {
    }

    /**
     * Returns the ordered set of workspace identifiers the user can access.
     * Order follows the natural hierarchy: system → admin → content → teacher → student → parent.
     */
    public static Set<String> resolve(Set<String> permissions) {
        Set<String> workspaces = new LinkedHashSet<>();
        if (permissions.contains(SYSTEM_WORKSPACE_ACCESS))  workspaces.add("system");
        if (permissions.contains(ADMIN_WORKSPACE_ACCESS))   workspaces.add("admin");
        if (permissions.contains(CONTENT_WORKSPACE_ACCESS)) workspaces.add("content");
        if (permissions.contains(TEACHER_WORKSPACE_ACCESS)) workspaces.add("teacher");
        if (permissions.contains(STUDENT_WORKSPACE_ACCESS)) workspaces.add("student");
        if (permissions.contains(PARENT_WORKSPACE_ACCESS))  workspaces.add("parent");
        return workspaces;
    }
}
