package ru.ildar.schoolpoint.workspace.model;

/**
 * Represents a workspace that a user can access.
 *
 * <p>Each workspace has a {@link #slug} (used in {@code availableWorkspaces})
 * and a {@link #permissionCode} (the derived permission checked by
 * {@code PermissionGuard} on the frontend).
 *
 * <p>Workspace permissions are <b>derived</b> from the user's primary role.
 * They are never stored in {@code role_permissions}.
 */
public enum Workspace {
    SYSTEM("system", "SYSTEM_WORKSPACE_ACCESS"),
    ADMIN("admin", "ADMIN_WORKSPACE_ACCESS"),
    CONTENT("content", "CONTENT_WORKSPACE_ACCESS"),
    TEACHER("teacher", "TEACHER_WORKSPACE_ACCESS"),
    STUDENT("student", "STUDENT_WORKSPACE_ACCESS"),
    PARENT("parent", "PARENT_WORKSPACE_ACCESS");

    private final String slug;
    private final String permissionCode;

    Workspace(String slug, String permissionCode) {
        this.slug = slug;
        this.permissionCode = permissionCode;
    }

    public String getSlug() {
        return slug;
    }

    public String getPermissionCode() {
        return permissionCode;
    }
}
