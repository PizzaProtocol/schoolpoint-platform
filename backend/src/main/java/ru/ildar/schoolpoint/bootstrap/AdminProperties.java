package ru.ildar.schoolpoint.bootstrap;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.lang.Nullable;
import org.springframework.validation.annotation.Validated;

/**
 * Immutable configuration properties for admin bootstrap synchronization.
 *
 * <p>Properties are loaded from application.yml under the 'app.admin' prefix.
 * All fields are validated using Bean Validation annotations.
 *
 * <p><b>Contract:</b>
 * <ul>
 *   <li>{@code username} — technical login identifier, must be unique</li>
 *   <li>{@code email} — admin contact email</li>
 *   <li>{@code password} — bootstrap password (used once at creation, never persisted)</li>
 *   <li>{@code displayName} — optional person name, may be null; never a role name or username</li>
 * </ul>
 */
@Validated
@ConfigurationProperties(prefix = "app.admin")
public record AdminProperties(

        /**
         * Admin username for login.
         * <p>Must be unique, lowercase, alphanumeric with underscores only.
         * Spaces and special characters are not permitted.
         */
        @NotBlank(message = "Admin username must not be blank")
        @Pattern(
                regexp = "^[a-z0-9_]+$",
                message = "Admin username must contain only lowercase letters, digits, and underscores"
        )
        String username,

        /**
         * Admin email address.
         * <p>Used for account notifications and as a recovery contact.
         */
        @NotBlank(message = "Admin email must not be blank")
        @Email(message = "Admin email must be a valid email address")
        String email,

        /**
         * Bootstrap password for initial admin creation.
         * <p>Used exactly once at account creation when bootstrap creates a new admin.
         * If bootstrap is disabled ({@code enabled=false}), this field is ignored.
         * <p>Validation occurs in {@link AdminBootstrapService} when actually creating
         * the admin — not at configuration binding time. This allows bootstrap to be
         * disabled without requiring a password.
         * <p>Single source of this value is the {@code BOOTSTRAP_ADMIN_INITIAL_PASSWORD}
         * environment variable, referenced by {@code application-{profile}.yml}.
         * It is never read directly by business code — only through this property.
         * In production, must not be a weak or default password.
         */
        String password,

        /**
         * Admin display name.
         * <p>Optional — may be {@code null}.
         * This is a person's display name (e.g. "Иван Петров"), never a role name
         * ("System Administrator", "Admin") or username.
         * <p>When {@code null}, the frontend may fall back to showing the username.
         */
        @Nullable
        String displayName,

        /**
         * Enable synchronization of existing admin user on startup.
         * <p>When true, existing admin will be checked for structural consistency
         * (role assignment only — credentials are never touched). When false,
         * bootstrap only creates a missing admin without modifying existing
         * user data.
         * <p>Default is false to prevent accidental modifications in production.
         */
        @DefaultValue("false")
        boolean syncOnStartup,

        /**
         * Enforce strict password policy for bootstrap password.
         * <p>When true (default), the bootstrap password must meet production-grade
         * complexity requirements (min 12 chars, uppercase, lowercase, digit, special).
         * When false, complexity validation is skipped for development environments.
         * <p>In production profile, this option is forced to true regardless of configuration.
         */
        @DefaultValue("true")
        boolean strictPasswordPolicy,

        /**
         * Enable admin bootstrap on startup.
         * <p>When true, bootstrap will create admin if missing and optionally synchronize
         * if {@link #syncOnStartup} is enabled. When false, bootstrap is disabled and
         * the system will fail-fast on startup if no admin exists.
         * <p>Default is true to ensure the system always has an administrator.
         */
        @DefaultValue("true")
        boolean enabled

) {
}
