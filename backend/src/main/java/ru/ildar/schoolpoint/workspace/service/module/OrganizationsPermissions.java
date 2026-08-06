package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the ORGANIZATIONS module.
 *
 * <p>Includes: Organizations, Schools, School Classes.
 */
public final class OrganizationsPermissions {

    private OrganizationsPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Organization
        "ORGANIZATION_VIEW",
        "ORGANIZATION_CREATE",
        "ORGANIZATION_EDIT",
        "ORGANIZATION_DELETE",

        // School
        "SCHOOL_VIEW",
        "SCHOOL_MANAGE",

        // School Class
        "SCHOOL_CLASS_VIEW",
        "SCHOOL_CLASS_MANAGE"
    );
}
