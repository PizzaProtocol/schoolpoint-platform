package ru.ildar.schoolpoint.authorization.security.model;

/**
 * Business bounded context (DDD) that a permission belongs to.
 *
 * <p>Each permission is owned by exactly one <strong>domain</strong>,
 * which identifies <em>what business area</em> it controls
 * (e.g. ASSESSMENT for grades and quizzes, CURRICULUM for topics and lessons).
 *
 * <p>This is distinct from {@link PermissionCategory}:
 * <ul>
 *   <li><strong>Domain</strong> — business ownership (DDD bounded context).
 *       Used for authorization logic and stored in the {@code domain} column
 *       of the {@code permissions} table as a {@code permission_domain} enum.</li>
 *   <li><strong>Category</strong> — UI placement in the admin panel
 *       ({@link PermissionCategory#getTranslationKey()} for i18n).</li>
 * </ul>
 *
 * <p>Domain and category often have the same value but serve different purposes.
 * For example, {@code SYSTEM_ADMIN} has {@code domain=SYSTEM} but
 * {@code category=SECURITY} — it is a system-level permission displayed
 * in the Security section of the UI.
 *
 * <p>This enum MUST be kept in sync with permission-catalog.yaml.
 *
 * @see PermissionCategory
 */
public enum PermissionDomain {
    DASHBOARD,
    USERS,
    SECURITY,
    AUDIT,
    SETTINGS,
    INFRASTRUCTURE,
    SYSTEM,
    MEDIA,
    ORGANIZATION,
    IDENTITY,
    ONBOARDING,
    CURRICULUM,
    ASSESSMENT,
    GAMIFICATION,
    WORKSPACE,
    REPORTING,
    EDUCATION_SYSTEM;

    /**
     * Returns the stable API identifier for this domain.
     * <p>Use this instead of {@code name()} to decouple the API
     * contract from Java enum naming conventions.
     */
    public String getCode() {
        return name();
    }
}
