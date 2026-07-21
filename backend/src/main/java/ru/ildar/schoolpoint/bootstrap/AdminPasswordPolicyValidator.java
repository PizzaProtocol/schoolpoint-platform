package ru.ildar.schoolpoint.bootstrap;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Validator for admin password policy compliance.
 *
 * <p>Enforces production-grade password complexity requirements:
 * <ul>
 *   <li>Minimum length of 12 characters</li>
 *   <li>At least one uppercase letter (Unicode-aware for BMP)</li>
 *   <li>At least one lowercase letter (Unicode-aware for BMP)</li>
 *   <li>At least one digit (Unicode-aware for BMP)</li>
 *   <li>At least one special character (non-alphanumeric, Unicode-aware for BMP)</li>
 * </ul>
 *
 * <p><b>Unicode Support:</b>
 * This validator uses Java's built-in Character methods which are Unicode-aware:
 * <ul>
 *   <li>{@link Character#isUpperCase(char)} - supports Unicode uppercase letters (BMP)</li>
 *   <li>{@link Character#isLowerCase(char)} - supports Unicode lowercase letters (BMP)</li>
 *   <li>{@link Character#isDigit(char)} - supports Unicode digits (BMP)</li>
 *   <li>{@link Character#isLetterOrDigit(char)} - supports Unicode letters and digits (BMP)</li>
 * </ul>
 *
 * <p>This allows passwords with Cyrillic, Greek, Arabic, and other Unicode characters
 * from the Basic Multilingual Plane (BMP) while still enforcing complexity requirements.
 *
 * <p><b>Note:</b> Supplementary plane characters (surrogate pairs) are not fully supported
 * due to char-based iteration. This is an acceptable trade-off for password validation
 * as supplementary characters are rare in password use cases.
 *
 * <p>This validator is reusable and testable, encapsulating all password policy logic
 * separate from service layer business logic.
 *
 * <p><b>Production Security Enforcement:</b>
 * If the application is running in production profile and allow-insecure-passwords is enabled,
 * the validator will throw an IllegalStateException to prevent security misconfiguration.
 */
@Slf4j
@Component
public class AdminPasswordPolicyValidator {

    private static final int MINIMUM_LENGTH = 12;

    private final Environment environment;

    public AdminPasswordPolicyValidator(Environment environment) {
        this.environment = environment;
    }

    /**
     * Validates that the password meets production-grade security requirements.
     *
     * <p>When {@code strictPasswordPolicy} is true, the password must meet complexity
     * requirements (min 12 chars, uppercase, lowercase, digit, special character).
     * When false, validation is skipped (development mode).
     *
     * <p>In production profile, strict policy is always enforced regardless of config.
     *
     * @param password the password to validate
     * @param strictPasswordPolicy if true, password complexity validation is enforced
     * @throws IllegalStateException if password does not meet complexity requirements
     * @throws IllegalStateException if production profile active with strictPasswordPolicy=false
     */
    public void validate(String password, boolean strictPasswordPolicy) {
        enforceProductionSecurity(strictPasswordPolicy);

        if (!strictPasswordPolicy) {
            return;
        }

        if (password == null || password.isBlank()) {
            throw new IllegalStateException("Admin password must not be blank");
        }

        validateLength(password);
        validateComplexity(password);
    }

    /**
     * Enforces production security by blocking insecure password configuration in production.
     *
     * @param strictPasswordPolicy the strict-password-policy configuration value
     * @throws IllegalStateException if production profile active with strictPasswordPolicy=false
     */
    private void enforceProductionSecurity(boolean strictPasswordPolicy) {
        if (isProductionProfile() && !strictPasswordPolicy) {
            String errorMsg = "SECURITY VIOLATION: strict-password-policy is disabled in production profile. " +
                    "This configuration is not allowed in production environments. " +
                    "Please set app.admin.strict-password-policy=true and use a strong password.";
            log.error(errorMsg);
            throw new IllegalStateException(errorMsg);
        }
    }

    /**
     * Checks if the current active profile is a production profile.
     *
     * @return true if production profile is active
     */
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
