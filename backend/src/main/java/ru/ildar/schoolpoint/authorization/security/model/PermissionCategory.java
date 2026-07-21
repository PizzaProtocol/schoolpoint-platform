package ru.ildar.schoolpoint.authorization.security.model;

/**
 * Permission categories corresponding to bounded contexts.
 *
 * <p>This enum MUST be kept in sync with permission-catalog.yaml
 * (the single source of truth). Any change must start in the catalog.
 *
 * <p>Categories used by ACTIVE permissions:
 * USERS, SECURITY, AUDIT, SETTINGS, DASHBOARD, CURRICULUM,
 * ORGANIZATION, ASSESSMENT, GAMIFICATION, WORKSPACE, REPORTS,
 * INFRASTRUCTURE
 */
public enum PermissionCategory {
    USERS("permission.category.users"),
    SECURITY("permission.category.security"),
    AUDIT("permission.category.audit"),
    SETTINGS("permission.category.settings"),
    DASHBOARD("permission.category.dashboard"),
    CURRICULUM("permission.category.curriculum"),
    ORGANIZATION("permission.category.organization"),
    ASSESSMENT("permission.category.assessment"),
    GAMIFICATION("permission.category.gamification"),
    WORKSPACE("permission.category.workspace"),
    REPORTS("permission.category.reports"),
    INFRASTRUCTURE("permission.category.infrastructure");

    private final String code;
    private final String translationKey;

    PermissionCategory(String translationKey) {
        this.code = name();
        this.translationKey = translationKey;
    }

    /**
     * Returns the stable API identifier for this category.
     * <p>Use this instead of {@code name()} to decouple the API
     * contract from Java enum naming conventions.
     */
    public String getCode() {
        return code;
    }

    public String getTranslationKey() {
        return translationKey;
    }
}
