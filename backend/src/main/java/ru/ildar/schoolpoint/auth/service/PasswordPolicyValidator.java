package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.Set;

/**
 * Programmatic password policy enforcer.
 *
 * <p>Policy (OWASP-aligned):
 * <ul>
 *   <li>Minimum 8 characters</li>
 *   <li>Maximum 128 characters</li>
 *   <li>At least one uppercase letter (A-Z)</li>
 *   <li>At least one lowercase letter (a-z)</li>
 *   <li>At least one digit (0-9)</li>
 *   <li>At least one special character from the allowed ASCII set</li>
 *   <li>No whitespace characters (spaces, tabs, newlines, etc.)</li>
 * </ul>
 *
 * <p>Special characters are explicitly whitelisted to ASCII printable symbols only.
 * This prevents security issues with unicode symbols, emojis, and control characters.
 *
 * <p>Maximum length is enforced to protect against:
 * <ul>
 *   <li>BCrypt abuse (hashing performance degradation)</li>
 *   <li>Oversized payload attacks</li>
 *   <li>Password hashing DoS vectors</li>
 * </ul>
 *
 * <p>Logic is explicit and procedural (not regex-based) to:
 * <ul>
 *   <li>Keep policy changes local to this class</li>
 *   <li>Make validation logic easy to audit</li>
 *   <li>Allow future centralization of error messages via fail() helper</li>
 * </ul>
 */
@Component
public class PasswordPolicyValidator {

    private static final int MIN_LENGTH = 8;
    private static final int MAX_LENGTH = 128;

    /**
     * Whitelist of allowed ASCII special characters.
     *
     * <p>Only these specific characters are accepted as special characters.
     * This prevents acceptance of unicode symbols, emojis, control characters,
     * and other potentially problematic characters.
     */
    private static final Set<Character> ALLOWED_SPECIAL_CHARACTERS = Set.of(
            '!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '_', '+', '-',
            '=', '[', ']', '{', '}', '|', ';', ':', '\'', '"', ',', '.', '/',
            '<', '>', '?', '\\', '~'
    );

    public void validate(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new BusinessException("Password must be at least " + MIN_LENGTH + " characters long");
        }

        if (password.length() > MAX_LENGTH) {
            throw new BusinessException("Password must not exceed " + MAX_LENGTH + " characters");
        }

        // DEBUG: диагностика — раскомментировать при проблемах с валидацией
        // System.out.println("PASSWORD_VALIDATE: len=" + password.length() + " hasExcl=" + password.contains("!") + " lastCharCode=" + (int) password.charAt(password.length()-1));

        boolean hasUpper = false;
        boolean hasLower = false;
        boolean hasDigit = false;
        boolean hasSpecial = false;

        for (char c : password.toCharArray()) {
            // Check for whitespace first - reject immediately
            if (Character.isWhitespace(c)) {
                throw new BusinessException("Password must not contain whitespace characters");
            }

            // Explicit character type checks with continue for clarity
            if (Character.isUpperCase(c)) {
                hasUpper = true;
                continue;
            }

            if (Character.isLowerCase(c)) {
                hasLower = true;
                continue;
            }

            if (Character.isDigit(c)) {
                hasDigit = true;
                continue;
            }

            // Check if character is in the allowed special character whitelist
            if (ALLOWED_SPECIAL_CHARACTERS.contains(c)) {
                hasSpecial = true;
                continue;
            }

            // If we reach here, the character is not allowed
            fail("Password contains unsupported characters");
        }

        if (!hasUpper) {
            fail("Password must contain at least one uppercase letter");
        }
        if (!hasLower) {
            fail("Password must contain at least one lowercase letter");
        }
        if (!hasDigit) {
            fail("Password must contain at least one digit");
        }
        if (!hasSpecial) {
            fail("Password must contain at least one special character");
        }
    }

    /**
     * Helper method for throwing validation failures.
     *
     * <p>Centralizes error throwing to allow for future enhancements such as:
     * <ul>
     *   <li>Logging validation failures</li>
     *   <li>Custom exception types</li>
     *   <li>Error message localization</li>
     * </ul>
     *
     * @param message the error message
     * @throws BusinessException always
     */
    private void fail(String message) {
        throw new BusinessException(message);
    }
}
