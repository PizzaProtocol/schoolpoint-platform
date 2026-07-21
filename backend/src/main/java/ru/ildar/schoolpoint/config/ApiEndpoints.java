package ru.ildar.schoolpoint.config;

public final class ApiEndpoints {

    private ApiEndpoints() {}

    // --- Auth ---
    public static final String LOGIN = "/api/v1/identity/login";
    public static final String LOGIN_ALT = "/api/v1/auth/login";
    public static final String VERIFY_EMAIL = "/api/v1/identity/verify-email";
    public static final String VERIFY_EMAIL_ALT = "/api/v1/auth/verify-email";
    public static final String PASSWORD_RESET = "/api/v1/identity/password/reset/**";
    public static final String PASSWORD_RESET_ALT = "/api/v1/auth/password/reset/**";
    public static final String SET_PASSWORD = "/api/v1/auth/set-password";

    // --- Onboarding ---
    public static final String STUDENT_REGISTER = "/api/v1/onboarding/students/register";
    public static final String INVITATION_TOKEN = "/api/v1/onboarding/invitations/{token}";
    public static final String INVITATION_ACCEPT = "/api/v1/onboarding/invitations/{token}/accept";
    public static final String INVITATION_DECLINE = "/api/v1/onboarding/invitations/{token}/decline";

    // --- Setup ---
    public static final String SETUP_STATUS = "/api/v1/setup/status";
    public static final String SETUP_INITIAL_ADMIN = "/api/v1/setup/initial-admin";

    // --- Account ---
    public static final String EMAIL_CONFIRM = "/api/v1/account/email/confirm";

    // --- Admin ---
    public static final String ADMIN_DIAGNOSTIC = "/api/v1/admin/diagnostic/**";

    // --- Actuator ---
    public static final String ACTUATOR_PREFIX = "/actuator";
    public static final String ACTUATOR_MAIL = "/actuator/mail";
    public static final String ACTUATOR_HEALTH = "/actuator/health";

    // --- Swagger / OpenAPI ---
    public static final String SWAGGER_PREFIX = "/swagger-ui";
    public static final String SWAGGER_UI = "/swagger-ui/**";
    public static final String SWAGGER_HTML = "/swagger-ui.html";
    public static final String API_DOCS_PREFIX = "/v3/api-docs";
    public static final String API_DOCS = "/v3/api-docs/**";
    public static final String API_DOCS_YAML = "/v3/api-docs.yaml";

    // --- Infrastructure ---
    public static final String FAVICON = "/favicon.ico";
    public static final String ALL_PATHS = "/**";
}
