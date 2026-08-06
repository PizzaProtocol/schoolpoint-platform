package ru.ildar.schoolpoint.workspace.model;

/**
 * Functional modules of the SchoolPoint application.
 *
 * <p>Modules are purely navigational — they group related pages and features
 * in the UI. They do NOT participate in authorization.
 *
 * <p>Available modules are computed from the user's permissions via
 * {@link ru.ildar.schoolpoint.workspace.service.ApplicationModuleResolver}.
 */
public enum ApplicationModule {
    DASHBOARD,
    CONTENT_STUDIO,
    ASSESSMENTS,
    ACADEMIC,
    USERS,
    ORGANIZATIONS,
    REFERENCE_DATA,
    GAMIFICATION,
    AUDIT,
    REPORTS,
    SETTINGS
}
