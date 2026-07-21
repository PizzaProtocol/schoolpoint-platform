package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for PasswordPolicyValidator.
 *
 * <p>Tests cover:
 * <ul>
 *   <li>Valid passwords that should pass validation</li>
 *   <li>Invalid passwords missing required character types</li>
 *   <li>Passwords with whitespace (spaces, tabs, newlines)</li>
 *   <li>Passwords with invalid unicode/emoji characters</li>
 *   <li>Passwords with invalid characters not in whitelist</li>
 * </ul>
 */
class PasswordPolicyValidatorTest {

    private PasswordPolicyValidator validator;

    @BeforeEach
    void setUp() {
        validator = new PasswordPolicyValidator();
    }

    // ===== Valid passwords =====

    @Test
    void validate_validPasswordWithExclamation() {
        assertDoesNotThrow(() -> validator.validate("Password1!"));
    }

    @Test
    void validate_validPasswordWithHash() {
        assertDoesNotThrow(() -> validator.validate("Admin123#"));
    }

    @Test
    void validate_validPasswordWithMultipleSpecialChars() {
        assertDoesNotThrow(() -> validator.validate("Pass@word123!"));
    }

    @Test
    void validate_validPasswordWithBackslash() {
        assertDoesNotThrow(() -> validator.validate("Password1\\"));
    }

    @Test
    void validate_validPasswordWithTilde() {
        assertDoesNotThrow(() -> validator.validate("Password1~"));
    }

    // ===== Missing character types =====

    @Test
    void validate_missingUppercase() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("password1!"));
        assertTrue(ex.getMessage().contains("uppercase"));
    }

    @Test
    void validate_missingLowercase() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("PASSWORD1!"));
        assertTrue(ex.getMessage().contains("lowercase"));
    }

    @Test
    void validate_missingDigit() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password!"));
        assertTrue(ex.getMessage().contains("digit"));
    }

    @Test
    void validate_missingSpecial() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password1"));
        assertTrue(ex.getMessage().contains("special"));
    }

    // ===== Too short =====

    @Test
    void validate_tooShort() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Pass1!"));
        assertTrue(ex.getMessage().contains("8 characters"));
    }

    // ===== Too long =====

    @Test
    void validate_tooLong() {
        String longPassword = "A".repeat(129) + "1!";
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate(longPassword));
        assertTrue(ex.getMessage().contains("exceed") || ex.getMessage().contains("128"));
    }

    // ===== Whitespace characters =====

    @Test
    void validate_containsSpace() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password 1!"));
        assertTrue(ex.getMessage().contains("whitespace") || ex.getMessage().contains("WHITESPACE"));
    }

    @Test
    void validate_containsTab() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password\t1!"));
        assertTrue(ex.getMessage().contains("whitespace") || ex.getMessage().contains("WHITESPACE"));
    }

    @Test
    void validate_containsNewline() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password\n1!"));
        assertTrue(ex.getMessage().contains("whitespace") || ex.getMessage().contains("WHITESPACE"));
    }

    // ===== Invalid unicode/emoji characters =====

    @Test
    void validate_containsEmoji() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password1💩"));
        assertTrue(ex.getMessage().contains("unsupported characters"));
    }

    @Test
    void validate_containsUnicodeSymbol() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password1©"));
        assertTrue(ex.getMessage().contains("unsupported characters"));
    }

    // ===== Invalid characters not in whitelist =====

    @Test
    void validate_containsBacktick() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate("Password1`"));
        assertTrue(ex.getMessage().contains("unsupported characters"));
    }

    // ===== Null and empty =====

    @Test
    void validate_nullPassword() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate(null));
        assertTrue(ex.getMessage().contains("8 characters"));
    }

    @Test
    void validate_emptyPassword() {
        BusinessException ex = assertThrows(BusinessException.class, () -> validator.validate(""));
        assertTrue(ex.getMessage().contains("8 characters"));
    }

    // ===== Edge cases with allowed special characters =====

    @Test
    void validate_allAllowedSpecialCharacters() {
        // Test that all whitelisted characters are accepted
        String specialChars = "!@#$%^&*()_+-=[]{}|;':\",./<>?";
        String password = "Aa1" + specialChars;
        assertDoesNotThrow(() -> validator.validate(password));
    }
}
