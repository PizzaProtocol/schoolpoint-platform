package ru.ildar.schoolpoint.auth.policy;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Elevated password policy for privileged accounts (bootstrap/setup creation).
 *
 * <ul>
 *   <li>Minimum length of 12 characters</li>
 *   <li>At least one uppercase letter (Unicode-aware for BMP)</li>
 *   <li>At least one lowercase letter (Unicode-aware for BMP)</li>
 *   <li>At least one digit (Unicode-aware for BMP)</li>
 *   <li>At least one special character (non-alphanumeric, Unicode-aware for BMP)</li>
 * </ul>
 *
 * <p><b>Strict mode:</b> controlled by {@code app.admin.strict-password-policy}
 * (default {@code true}). When disabled, complexity validation is skipped
 * (development only). In a production profile the strict mode is always forced
 * on regardless of configuration.
 */
@Slf4j
@Component
public class AdminPasswordPolicy implements PasswordPolicy {

    private static final int MINIMUM_LENGTH = 12;
    private static final String STRICT_PROPERTY = "app.admin.strict-password-policy";

    private final Environment environment;

    public AdminPasswordPolicy(Environment environment) {
        this.environment = environment;
    }

    @Override
    public void validate(String password) {
        boolean strict = environment.getProperty(STRICT_PROPERTY, Boolean.class, true);
        enforceProductionSecurity(strict);

        if (!strict) {
            return;
        }

        if (password == null || password.isBlank()) {
            throw new IllegalStateException("Admin password must not be blank");
        }

        validateLength(password);
        validateComplexity(password);
    }

    private void enforceProductionSecurity(boolean strict) {
        if (isProductionProfile() && !strict) {
            String errorMsg = "SECURITY VIOLATION: strict-password-policy is disabled in production profile. " +
                    "This configuration is not allowed in production environments. " +
                    "Please set app.admin.strict-password-policy=true and use a strong password.";
            log.error(errorMsg);
            throw new IllegalStateException(errorMsg);
        }
    }

    private boolean isProductionProfile() {
        String[] activeProfiles = environment.getActiveProfiles();
        for (String profile : activeProfiles) {
            if (profile.equalsIgnoreCase("prod") || profile.equalsIgnoreCase("production")) {
                return true;
            }
        }
        return false;
    }

    private void validateLength(String password) {
        if (password.length() < MINIMUM_LENGTH) {
            throw new IllegalStateException(String.format(
                    "Admin password must be at least %d characters long (current length: %d). " +
                    "Set app.admin.strict-password-policy=false to skip validation in development.",
                    MINIMUM_LENGTH,
                    password.length()
            ));
        }
    }

    private void validateComplexity(String password) {
        boolean hasUppercase = false;
        boolean hasLowercase = false;
        boolean hasDigit = false;
        boolean hasSpecial = false;

        for (int i = 0; i < password.length(); i++) {
            char c = password.charAt(i);
            if (Character.isUpperCase(c)) {
                hasUppercase = true;
            } else if (Character.isLowerCase(c)) {
                hasLowercase = true;
            } else if (Character.isDigit(c)) {
                hasDigit = true;
            } else if (!Character.isLetterOrDigit(c)) {
                hasSpecial = true;
            }
        }

        if (!hasUppercase) {
            throw new IllegalStateException(
                    "Admin password must contain at least one uppercase letter. " +
                    "Set app.admin.strict-password-policy=false to skip validation in development."
            );
        }

        if (!hasLowercase) {
            throw new IllegalStateException(
                    "Admin password must contain at least one lowercase letter. " +
                    "Set app.admin.strict-password-policy=false to skip validation in development."
            );
        }

        if (!hasDigit) {
            throw new IllegalStateException(
                    "Admin password must contain at least one digit. " +
                    "Set app.admin.strict-password-policy=false to skip validation in development."
            );
        }

        if (!hasSpecial) {
            throw new IllegalStateException(
                    "Admin password must contain at least one special character. " +
                    "Set app.admin.strict-password-policy=false to skip validation in development."
            );
        }
    }
}
