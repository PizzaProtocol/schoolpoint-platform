package ru.ildar.schoolpoint.authorization.security.model;

/**
 * UI grouping for admin panel navigation.
 *
 * <p>Each permission is assigned to a <strong>category</strong> that determines
 * where it appears in the admin panel and what translation key is used
 * for its display name ({@link #getTranslationKey()}).
 *
 * <p>This is distinct from {@link PermissionDomain}:
 * <ul>
 *   <li><strong>Category</strong> — UI placement in the admin panel.
 *       Used for navigation, filtering, and i18n display names.</li>
 *   <li><strong>Domain</strong> — business bounded context (DDD).
 *       Used for authorization logic ({@code permissions.domain} column).</li>
 * </ul>
 *
 * <p>Domain and category often have the same value but serve different purposes.
 * For example, {@code SYSTEM_ADMIN} has {@code domain=SYSTEM} but
 * {@code category=SECURITY} — it is a system-level permission displayed
 * in the Security section of the UI.
 *
 * <p>This enum MUST be kept in sync with permission-catalog.yaml
 * (the single source of truth). Any change must start in the catalog.
 *
 * @see PermissionDomain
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
    INFRASTRUCTURE("permission.category.infrastructure"),
    EDUCATION_SYSTEM("permission.category.education_system"),
    CONTENT("permission.category.content"),
    MEDIA("permission.category.media");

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
