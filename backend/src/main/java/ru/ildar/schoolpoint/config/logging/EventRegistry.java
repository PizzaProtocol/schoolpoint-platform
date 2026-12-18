package ru.ildar.schoolpoint.config.logging;

import ch.qos.logback.classic.spi.IThrowableProxy;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

public final class EventRegistry {

    private EventRegistry() {}

    private static final Map<String, EventMeta> REGISTRY = new LinkedHashMap<>();

    public record EventMeta(
        LogEvent event,
        String level,
        String description,
        String suggestion,
        String category,
        Integer httpStatus,
        String severity,
        String documentationKey,
        String translationKey,
        String auditCategory,
        String metricsName
    ) {}

    static {
        // ── Auth ──────────────────────────────────────────────────
        reg(LogEvent.AUTH_LOGIN_REQUEST,           "INFO",  "Login request received",           null,                               "SECURITY", null,  "LOW",  "auth/login-request",     "auth.login.request",     "AUTH",   "auth.login.request");
        reg(LogEvent.AUTH_LOGIN_SUCCESS,           "INFO",  "Login successful",                 null,                               "SECURITY", 200,   "LOW",  "auth/login-success",     "auth.login.success",     "AUTH",   "auth.login.success");
        reg(LogEvent.AUTH_LOGIN_FAILED,            "WARN",  "Login failed",                    "Verify credentials and account status.", "SECURITY", 401, "MEDIUM", "auth/login-failed",  "auth.login.failed",      "AUTH",   "auth.login.failed");
        reg(LogEvent.AUTH_PASSWORD_RESET_REQUESTED,"INFO",  "Password reset requested",         null,                               "SECURITY", null,  "LOW",  "auth/password-reset-requested", "auth.password.reset.requested", "AUTH", "auth.password.reset.requested");
        reg(LogEvent.AUTH_PASSWORD_RESET_COMPLETED,"INFO",  "Password reset completed",         null,                               "SECURITY", null,  "LOW",  "auth/password-reset-completed", "auth.password.reset.completed", "AUTH", "auth.password.reset.completed");
        reg(LogEvent.AUTH_TOKEN_REFRESHED,         "INFO",  "Token refreshed",                  null,                               "SECURITY", null,  "LOW",  "auth/token-refreshed",   "auth.token.refreshed",   "AUTH",   "auth.token.refreshed");
        reg(LogEvent.AUTH_EMAIL_VERIFIED,          "INFO",  "Email verified",                   null,                               "SECURITY", null,  "LOW",  "auth/email-verified",    "auth.email.verified",    "AUTH",   "auth.email.verified");

        // ── User ──────────────────────────────────────────────────
        reg(LogEvent.USER_CREATED,                 "INFO",  "User created",                     null,                               "ADMIN",  201,    "LOW",  "user/created",           "user.created",           "ADMIN",  "user.created");
        reg(LogEvent.USER_LOCKED,                  "WARN",  "User locked",                     "Unlock the user account to restore access.", "ADMIN", null, "MEDIUM", "user/locked",        "user.locked",            "ADMIN",  "user.locked");
        reg(LogEvent.USER_UNLOCKED,                "INFO",  "User unlocked",                    null,                               "ADMIN",  null,   "LOW",  "user/unlocked",          "user.unlocked",          "ADMIN",  "user.unlocked");
        reg(LogEvent.USER_DELETED,                 "WARN",  "User deleted",                    "This action is irreversible.",     "ADMIN",  null,   "HIGH", "user/deleted",           "user.deleted",           "ADMIN",  "user.deleted");
        reg(LogEvent.USER_RESTORED,                "INFO",  "User restored",                    null,                               "ADMIN",  null,   "LOW",  "user/restored",          "user.restored",          "ADMIN",  "user.restored");
        reg(LogEvent.USER_UPDATED,                 "INFO",  "User updated",                     null,                               "ADMIN",  null,   "LOW",  "user/updated",           "user.updated",           "ADMIN",  "user.updated");
        reg(LogEvent.USER_PROVISIONED,             "INFO",  "User provisioned",                 null,                               "ADMIN",  null,   "LOW",  "user/provisioned",       "user.provisioned",       "ADMIN",  "user.provisioned");

        // ── Role ──────────────────────────────────────────────────
        reg(LogEvent.ROLE_CREATED,                 "INFO",  "Role created",                     null,                               "ADMIN",  201,    "LOW",  "role/created",           "role.created",           "ADMIN",  "role.created");
        reg(LogEvent.ROLE_UPDATED,                 "INFO",  "Role updated",                     null,                               "ADMIN",  null,   "LOW",  "role/updated",           "role.updated",           "ADMIN",  "role.updated");
        reg(LogEvent.ROLE_DELETED,                 "WARN",  "Role deleted",                    "Verify role assignments before deletion.", "ADMIN", null, "MEDIUM", "role/deleted",       "role.deleted",           "ADMIN",  "role.deleted");
        reg(LogEvent.ROLE_PERMISSIONS_CHANGED,     "INFO",  "Role permissions changed",          null,                               "ADMIN",  null,   "LOW",  "role/permissions-changed", "role.permissions.changed", "ADMIN", "role.permissions.changed");

        // ── Grade ─────────────────────────────────────────────────
        reg(LogEvent.GRADE_CREATED,                "INFO",  "Grade created",                    null,                               "BUSINESS", 201, "LOW",  "grade/created",          "grade.created",          "BUSINESS", "grade.created");
        reg(LogEvent.GRADE_UPDATED,                "INFO",  "Grade updated",                    null,                               "BUSINESS", null, "LOW",  "grade/updated",          "grade.updated",          "BUSINESS", "grade.updated");
        reg(LogEvent.GRADE_DELETED,                "WARN",  "Grade deleted",                    null,                               "BUSINESS", null, "MEDIUM", "grade/deleted",        "grade.deleted",          "BUSINESS", "grade.deleted");

        // ── Subject ───────────────────────────────────────────────
        reg(LogEvent.SUBJECT_CREATED,              "INFO",  "Subject created",                  null,                               "BUSINESS", 201, "LOW",  "subject/created",        "subject.created",        "BUSINESS", "subject.created");
        reg(LogEvent.SUBJECT_UPDATED,              "INFO",  "Subject updated",                  null,                               "BUSINESS", null, "LOW",  "subject/updated",        "subject.updated",        "BUSINESS", "subject.updated");
        reg(LogEvent.SUBJECT_DELETED,              "WARN",  "Subject deleted",                  null,                               "BUSINESS", null, "MEDIUM", "subject/deleted",      "subject.deleted",        "BUSINESS", "subject.deleted");

        // ── Dictionary ────────────────────────────────────────────
        reg(LogEvent.DICTIONARY_CREATED,           "INFO",  "Dictionary entry created",          null,                               "BUSINESS", 201, "LOW",  "dictionary/created",     "dictionary.created",     "BUSINESS", "dictionary.created");
        reg(LogEvent.DICTIONARY_UPDATED,           "INFO",  "Dictionary entry updated",          null,                               "BUSINESS", null, "LOW",  "dictionary/updated",     "dictionary.updated",     "BUSINESS", "dictionary.updated");
        reg(LogEvent.DICTIONARY_DELETED,           "WARN",  "Dictionary entry deleted",          null,                               "BUSINESS", null, "MEDIUM", "dictionary/deleted",   "dictionary.deleted",     "BUSINESS", "dictionary.deleted");

        // ── Validation ────────────────────────────────────────────
        reg(LogEvent.UNAUTHORIZED,                 "WARN",  "Authentication required",          "Provide valid credentials and retry.", "SECURITY", 401, "MEDIUM", "auth/unauthorized", "auth.unauthorized", "AUTH", "auth.unauthorized");
        reg(LogEvent.FORBIDDEN,                    "WARN",  "Access denied",                    "Current user has insufficient permissions.", "SECURITY", 403, "MEDIUM", "auth/forbidden", "auth.forbidden", "AUTH", "auth.forbidden");
        // HTTP 400 matches GlobalExceptionHandler and ErrorRegistry (validation contract, BE-3.2).
        reg(LogEvent.VALIDATION_ERROR,             "WARN",  "Request validation failed",        "Check field validation errors in the response body.", "VALIDATION", 400, "MEDIUM", "validation/error", "validation.error", "VALIDATION", "validation.error");

        // ── Request ───────────────────────────────────────────────
        reg(LogEvent.BUSINESS_ERROR,               "WARN",  "Business validation failed",       "Verify request body and business rules.", "BUSINESS", 400, "LOW",  "business/validation-failed", "business.validation.failed", "BUSINESS", "business.validation.failed");
        reg(LogEvent.INVALID_ARGUMENT,             "WARN",  "Invalid argument",                 "Check the provided argument value.", "VALIDATION", 400, "LOW",  "business/invalid-argument", "business.invalid.argument", "VALIDATION", "business.invalid.argument");
        reg(LogEvent.METHOD_NOT_ALLOWED,           "WARN",  "HTTP method not allowed",          "Check the HTTP method used for this endpoint.", "VALIDATION", 405, "LOW", "http/method-not-allowed", "http.method.not.allowed", "VALIDATION", "http.method.not.allowed");

        // ── Conflict ──────────────────────────────────────────────
        reg(LogEvent.RESOURCE_CONFLICT,            "WARN",  "Resource conflict",               "Reload the resource and retry.",     "BUSINESS", 409, "MEDIUM", "business/resource-conflict", "business.resource.conflict", "BUSINESS", "business.resource.conflict");
        reg(LogEvent.OPTIMISTIC_LOCK,              "WARN",  "Optimistic locking conflict",     "Retry the operation with fresh data.", "DATABASE", 409, "MEDIUM", "conflict/optimistic-lock", "conflict.optimistic.lock", "DATABASE", "conflict.optimistic.lock");

        // ── Not Found ─────────────────────────────────────────────
        reg(LogEvent.RESOURCE_NOT_FOUND,            "WARN",  "Resource not found",              "Verify the identifier or resource existence.", "BUSINESS", 404, "LOW", "business/not-found", "business.not.found", "BUSINESS", "business.not.found");

        // ── Rate Limit ────────────────────────────────────────────
        reg(LogEvent.RATE_LIMIT_EXCEEDED,          "WARN",  "Rate limit exceeded",             "Implement backoff or reduce request frequency.", "INFRASTRUCTURE", 429, "MEDIUM", "rate-limit/exceeded", "rate.limit.exceeded", "RATE_LIMIT", "rate.limit.exceeded");

        // ── Performance ───────────────────────────────────────────
        reg(LogEvent.SLOW_QUERY,                   "WARN",  "Slow database query",             "Optimize query or add database index.", "DATABASE", null, "LOW",  "performance/slow-query", "performance.slow.query", "PERFORMANCE", "performance.slow.query");
        reg(LogEvent.SLOW_SERVICE,                 "WARN",  "Slow service method",             "Review method implementation for performance bottlenecks.", "BUSINESS", null, "LOW", "performance/slow-service", "performance.slow.service", "PERFORMANCE", "performance.slow.service");
        reg(LogEvent.SLOW_REQUEST,                 "WARN",  "Slow HTTP request",               "Review endpoint performance.",        "BUSINESS", null, "LOW",  "performance/slow-request", "performance.slow.request", "PERFORMANCE", "performance.slow.request");
        reg(LogEvent.QUERY_FAILED,                 "ERROR", "Database query failed",           "Check database connection and query syntax.", "DATABASE", 500, "HIGH", "performance/query-failed", "performance.query.failed", "PERFORMANCE", "performance.query.failed");
        reg(LogEvent.SERVICE_FAILED,               "ERROR", "Service method failed",           "Check service implementation and dependencies.", "BUSINESS", 500, "HIGH", "performance/service-failed", "performance.service.failed", "PERFORMANCE", "performance.service.failed");

        // ── Scheduler ─────────────────────────────────────────────
        reg(LogEvent.SCHEDULER_START,              "INFO",  "Scheduler job started",            null,                               "SYSTEM",  null,   "LOW",  "scheduler/started",      "scheduler.started",      "SCHEDULER", "scheduler.started");
        reg(LogEvent.SCHEDULER_COMPLETE,           "INFO",  "Scheduler job completed",          null,                               "SYSTEM",  null,   "LOW",  "scheduler/completed",    "scheduler.completed",    "SCHEDULER", "scheduler.completed");
        reg(LogEvent.SCHEDULER_FAILED,             "ERROR", "Scheduler job failed",            "Check scheduler job implementation and dependencies.", "SYSTEM", null, "HIGH", "scheduler/failed", "scheduler.failed", "SCHEDULER", "scheduler.failed");

        // ── System ────────────────────────────────────────────────
        reg(LogEvent.SYSTEM_STARTUP,               "INFO",  "Application started",              null,                               "SYSTEM",  null,   "LOW",  "system/startup",         "system.startup",         "SYSTEM",  "system.startup");
        reg(LogEvent.SYSTEM_SHUTDOWN,              "INFO",  "Application shutting down",        null,                               "SYSTEM",  null,   "LOW",  "system/shutdown",        "system.shutdown",        "SYSTEM",  "system.shutdown");
        reg(LogEvent.SYSTEM_ERROR,                 "ERROR", "System error",                    "Unexpected error. Contact development team.", "SYSTEM", 500, "CRITICAL", "system/error", "system.error", "SYSTEM", "system.error");
        reg(LogEvent.SYSTEM_HEALTH_CHECK,          "INFO",  "Health check",                     null,                               "SYSTEM",  null,   "LOW",  "system/health-check",    "system.health.check",    "SYSTEM",  "system.health.check");
    }

    // ── Exception-class to suggestion mapping ────────────────────

    private static final Map<String, String> EXCEPTION_SUGGESTIONS = new LinkedHashMap<>();

    static {
        exc("ru.ildar.schoolpoint.common.exception.BusinessException",
            "A business validation rule failed. Verify entity uniqueness or business constraints.");
        exc("ru.ildar.schoolpoint.common.exception.ConflictException",
            "Entity state conflict detected. Reload the entity and retry.");
        exc("ru.ildar.schoolpoint.common.exception.DuplicateException",
            "Entity already exists. Choose another identifier or update the existing entity.");
        exc("ru.ildar.schoolpoint.common.exception.NotFoundException",
            "Requested entity was not found. Verify identifier or existence of referenced object.");
        exc("ru.ildar.schoolpoint.common.exception.UnauthorizedException",
            "Authentication required. Provide valid credentials.");
        exc("ru.ildar.schoolpoint.common.exception.ForbiddenException",
            "Current user has insufficient permissions. Verify role or access rights.");
        exc("ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException",
            "Concurrent modification detected. Retry the operation with fresh data.");
        exc("ru.ildar.schoolpoint.common.exception.RateLimitExceededException",
            "API rate limit exceeded. Implement backoff or reduce request frequency.");
        exc("ru.ildar.schoolpoint.auth.security.JwtAuthenticationException",
            "JWT validation failed. Check token expiry, signature, or issuer.");
        exc("ru.ildar.schoolpoint.authorization.exception.AccessDeniedException",
            "Access denied. Verify the permission assignment for the current user.");
        exc("ru.ildar.schoolpoint.user.exception.UserNotFoundException",
            "User account not found. Check the user identifier or provisioning status.");
        exc("ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException",
            "Cannot delete the last system administrator. Promote another user first.");
        exc("ru.ildar.schoolpoint.user.exception.AdministratorMissingException",
            "No administrator account exists. Create one before performing this operation.");
        exc("ru.ildar.schoolpoint.onboarding.domain.InvitationExpiredException",
            "Invitation has expired. Request a new invitation.");
        exc("ru.ildar.schoolpoint.onboarding.domain.InvitationEmailMismatchException",
            "Email does not match the invitation. Use the invited email address.");
        exc("ru.ildar.schoolpoint.i18n.exception.UnsupportedLanguageException",
            "Unsupported language. Check available locales.");
        exc("ru.ildar.schoolpoint.setup.exception.SetupAlreadyCompletedException",
            "Setup has already been completed. Reset setup state to reconfigure.");
        exc("ru.ildar.schoolpoint.navigation.exception.NavigationValidationException",
            "Navigation configuration is invalid. Verify navigation tree structure.");
        exc("ru.ildar.schoolpoint.navigation.exception.NavigationTreeIntegrityException",
            "Navigation tree integrity check failed. Contact development team.");
        exc("ru.ildar.schoolpoint.user.identity.InvalidIdentifierException",
            "Invalid user identifier format. Check the provided identifier.");
        exc("ru.ildar.schoolpoint.common.mail.MailSendException",
            "Email delivery failed. Check mail provider configuration and network.");
        exc("ru.ildar.schoolpoint.audit.exception.AuditExportException",
            "Audit export failed. Check storage space and permissions.");
        exc("ru.ildar.schoolpoint.audit.exception.AuditIntegrityException",
            "Audit log integrity check failed. The audit trail may be corrupted.");
        exc("ru.ildar.schoolpoint.common.infrastructure.outbox.OutboxSerializationException",
            "Outbox event serialization failed. Check event payload format.");
        exc("ru.ildar.schoolpoint.common.exception.BaseException",
            "Check application business rules and input validation.");
    }

    // ── Registration helpers ───────────────────────────────────

    private static void reg(LogEvent event, String level, String description,
                             String suggestion, String category, Integer httpStatus,
                             String severity, String docKey, String translationKey,
                             String auditCategory, String metricsName) {
        REGISTRY.put(event.getCode(), new EventMeta(event, level, description, suggestion,
            category, httpStatus, severity, docKey, translationKey, auditCategory, metricsName));
    }

    private static void exc(String exceptionClass, String suggestion) {
        EXCEPTION_SUGGESTIONS.put(exceptionClass, suggestion);
    }

    // ── Public API ─────────────────────────────────────────────

    public static EventMeta get(LogEvent event) {
        return REGISTRY.get(event.getCode());
    }

    public static String suggestionFor(LogEvent event) {
        EventMeta meta = REGISTRY.get(event.getCode());
        return meta != null ? meta.suggestion() : null;
    }

    public static String suggestionForException(String exceptionClassName) {
        if (exceptionClassName == null) return null;
        return EXCEPTION_SUGGESTIONS.get(exceptionClassName);
    }

    public static String suggestionForThrowable(IThrowableProxy throwable) {
        Set<IThrowableProxy> visited = new HashSet<>();
        IThrowableProxy current = throwable;
        while (current != null && visited.add(current)) {
            String cn = current.getClassName();
            if (cn != null) {
                String s = EXCEPTION_SUGGESTIONS.get(cn);
                if (s != null) return s;
            }
            current = current.getCause();
        }
        return null;
    }
}
