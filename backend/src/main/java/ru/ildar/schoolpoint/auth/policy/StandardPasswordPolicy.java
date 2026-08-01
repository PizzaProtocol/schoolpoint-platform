package ru.ildar.schoolpoint.auth.policy;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.Set;

/**
 * Standard password policy for regular user accounts (OWASP-aligned).
 *
 * <ul>
 *   <li>Minimum 8 characters</li>
 *   <li>Maximum 128 characters</li>
 *   <li>At least one uppercase letter (A-Z)</li>
 *   <li>At least one lowercase letter (a-z)</li>
 *   <li>At least one digit (0-9)</li>
 *   <li>At least one special character from the allowed ASCII set</li>
 *   <li>No whitespace characters</li>
 * </ul>
 *
 * <p>Special characters are explicitly whitelisted to ASCII printable symbols
 * only. Maximum length protects against BCrypt abuse and oversized payloads.
 */
@Component
public class StandardPasswordPolicy implements PasswordPolicy {

    private static final int MIN_LENGTH = 8;
    private static final int MAX_LENGTH = 128;

    private static final Set<Character> ALLOWED_SPECIAL_CHARACTERS = Set.of(
            '!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '_', '+', '-',
            '=', '[', ']', '{', '}', '|', ';', ':', '\'', '"', ',', '.', '/',
            '<', '>', '?', '\\', '~'
    );

    @Override
    public void validate(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new BusinessException("Password must be at least " + MIN_LENGTH + " characters long");
        }

        if (password.length() > MAX_LENGTH) {
            throw new BusinessException("Password must not exceed " + MAX_LENGTH + " characters");
        }

        boolean hasUpper = false;
        boolean hasLower = false;
        boolean hasDigit = false;
        boolean hasSpecial = false;

        for (char c : password.toCharArray()) {
            if (Character.isWhitespace(c)) {
                throw new BusinessException("Password must not contain whitespace characters");
            }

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

            if (ALLOWED_SPECIAL_CHARACTERS.contains(c)) {
                hasSpecial = true;
                continue;
            }

            throw new BusinessException("Password contains unsupported characters");
        }

        if (!hasUpper) {
            throw new BusinessException("Password must contain at least one uppercase letter");
        }
        if (!hasLower) {
            throw new BusinessException("Password must contain at least one lowercase letter");
        }
        if (!hasDigit) {
            throw new BusinessException("Password must contain at least one digit");
        }
        if (!hasSpecial) {
            throw new BusinessException("Password must contain at least one special character");
        }
    }
}
