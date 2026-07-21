package ru.ildar.schoolpoint.config.logging;

public enum LogEvent {

    // ── Auth ──────────────────────────────────────────────────
    AUTH_LOGIN_REQUEST("AUTH.LOGIN_REQUEST", "Login request received"),
    AUTH_LOGIN_SUCCESS("AUTH.LOGIN_SUCCESS", "Login successful"),
    AUTH_LOGIN_FAILED("AUTH.LOGIN_FAILED", "Login failed"),
    AUTH_PASSWORD_RESET_REQUESTED("AUTH.PASSWORD_RESET_REQUESTED", "Password reset requested"),
    AUTH_PASSWORD_RESET_COMPLETED("AUTH.PASSWORD_RESET_COMPLETED", "Password reset completed"),
    AUTH_TOKEN_REFRESHED("AUTH.TOKEN_REFRESHED", "Token refreshed"),
    AUTH_EMAIL_VERIFIED("AUTH.EMAIL_VERIFIED", "Email verified"),

    // ── User ──────────────────────────────────────────────────
    USER_CREATED("USER.CREATED", "User created"),
    USER_LOCKED("USER.LOCKED", "User locked"),
    USER_UNLOCKED("USER.UNLOCKED", "User unlocked"),
    USER_DELETED("USER.DELETED", "User deleted"),
    USER_RESTORED("USER.RESTORED", "User restored"),
    USER_UPDATED("USER.UPDATED", "User updated"),
    USER_PROVISIONED("USER.PROVISIONED", "User provisioned"),

    // ── Role ──────────────────────────────────────────────────
    ROLE_CREATED("ROLE.CREATED", "Role created"),
    ROLE_UPDATED("ROLE.UPDATED", "Role updated"),
    ROLE_DELETED("ROLE.DELETED", "Role deleted"),
    ROLE_PERMISSIONS_CHANGED("ROLE.PERMISSIONS_CHANGED", "Role permissions changed"),

    // ── Grade ─────────────────────────────────────────────────
    GRADE_CREATED("GRADE.CREATED", "Grade created"),
    GRADE_UPDATED("GRADE.UPDATED", "Grade updated"),
    GRADE_DELETED("GRADE.DELETED", "Grade deleted"),

    // ── Subject ───────────────────────────────────────────────
    SUBJECT_CREATED("SUBJECT.CREATED", "Subject created"),
    SUBJECT_UPDATED("SUBJECT.UPDATED", "Subject updated"),
    SUBJECT_DELETED("SUBJECT.DELETED", "Subject deleted"),

    // ── Dictionary ────────────────────────────────────────────
    DICTIONARY_CREATED("DICTIONARY.CREATED", "Dictionary entry created"),
    DICTIONARY_UPDATED("DICTIONARY.UPDATED", "Dictionary entry updated"),
    DICTIONARY_DELETED("DICTIONARY.DELETED", "Dictionary entry deleted"),

    // ── Business ──────────────────────────────────────────────
    BUSINESS_ERROR("BUSINESS.VALIDATION_FAILED", "Business validation failed"),
    INVALID_ARGUMENT("BUSINESS.INVALID_ARGUMENT", "Invalid argument"),
    RESOURCE_CONFLICT("BUSINESS.RESOURCE_CONFLICT", "Resource conflict"),
    RESOURCE_NOT_FOUND("BUSINESS.RESOURCE_NOT_FOUND", "Resource not found"),

    // ── Auth / Security ───────────────────────────────────────
    UNAUTHORIZED("AUTH.UNAUTHORIZED", "Authentication required"),
    FORBIDDEN("AUTH.FORBIDDEN", "Access denied"),

    // ── Validation ────────────────────────────────────────────
    VALIDATION_ERROR("VALIDATION.ERROR", "Request validation failed"),

    // ── Database ──────────────────────────────────────────────
    OPTIMISTIC_LOCK("DATABASE.OPTIMISTIC_LOCK", "Optimistic locking conflict"),

    // ── HTTP (transport only) ─────────────────────────────────
    METHOD_NOT_ALLOWED("HTTP.METHOD_NOT_ALLOWED", "HTTP method not allowed"),

    // ── Infrastructure ────────────────────────────────────────
    RATE_LIMIT_EXCEEDED("INFRASTRUCTURE.RATE_LIMIT_EXCEEDED", "Rate limit exceeded"),

    // ── Performance ───────────────────────────────────────────
    SLOW_QUERY("PERFORMANCE.SLOW_QUERY", "Slow database query"),
    SLOW_SERVICE("PERFORMANCE.SLOW_SERVICE", "Slow service method"),
    SLOW_REQUEST("PERFORMANCE.SLOW_REQUEST", "Slow HTTP request"),
    QUERY_FAILED("PERFORMANCE.QUERY_FAILED", "Database query failed"),
    SERVICE_FAILED("PERFORMANCE.SERVICE_FAILED", "Service method failed"),

    // ── Scheduler ─────────────────────────────────────────────
    SCHEDULER_START("SCHEDULER.STARTED", "Scheduler job started"),
    SCHEDULER_COMPLETE("SCHEDULER.COMPLETED", "Scheduler job completed"),
    SCHEDULER_FAILED("SCHEDULER.FAILED", "Scheduler job failed"),

    // ── System ────────────────────────────────────────────────
    SYSTEM_STARTUP("SYSTEM.STARTUP", "Application started"),
    SYSTEM_SHUTDOWN("SYSTEM.SHUTDOWN", "Application shutting down"),
    SYSTEM_ERROR("SYSTEM.ERROR", "System error"),
    SYSTEM_HEALTH_CHECK("SYSTEM.HEALTH_CHECK", "Health check");

    private final String code;
    private final String defaultMessage;

    LogEvent(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

    public String getCode() {
        return code;
    }

    public String getDefaultMessage() {
        return defaultMessage;
    }

    @Override
    public String toString() {
        return "[" + code + "]";
    }
}
