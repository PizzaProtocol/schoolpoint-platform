package ru.ildar.schoolpoint.authorization.security.model;

/**
 * Bounded context that a permission belongs to.
 *
 * <p>Each permission is owned by exactly one domain, which identifies
 * the business area it controls (e.g. ASSESSMENT for grades and quizzes,
 * CURRICULUM for topics and lessons).
 *
 * <p>This enum MUST be kept in sync with permission-catalog.yaml.
 */
public enum PermissionDomain {
    DASHBOARD,
    USERS,
    SECURITY,
    AUDIT,
    SETTINGS,
    INFRASTRUCTURE,
    SYSTEM,
    ORGANIZATION,
    IDENTITY,
    ONBOARDING,
    CURRICULUM,
    ASSESSMENT,
    GAMIFICATION,
    WORKSPACE,
    REPORTING;

    /**
     * Returns the stable API identifier for this domain.
     * <p>Use this instead of {@code name()} to decouple the API
     * contract from Java enum naming conventions.
     */
    public String getCode() {
        return name();
    }
}
