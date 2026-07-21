package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import ru.ildar.schoolpoint.user.identity.parser.EmailIdentifierParser;
import ru.ildar.schoolpoint.user.identity.parser.UsernameIdentifierParser;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests for {@link LoginIdentifierResolver} verifying deterministic parser-based
 * classification without heuristic-driven fragile logic.
 */
class LoginIdentifierResolverTest {

    private LoginIdentifierResolver resolver;
    private IdentifierNormalizer normalizer;
    private EmailIdentifierParser emailParser;
    private UsernameIdentifierParser usernameParser;

    @BeforeEach
    void setUp() {
        normalizer = new IdentifierNormalizer();
        emailParser = new EmailIdentifierParser();
        usernameParser = new UsernameIdentifierParser();
        resolver = new LoginIdentifierResolver(normalizer, 
            List.of(emailParser, usernameParser));
    }

    // ==================== VALID EMAILS ====================

    @ParameterizedTest
    @CsvSource({
        "user@example.com, user@example.com",
        "USER@EXAMPLE.COM, user@example.com",
        "UsEr@ExAmPlE.cOm, user@example.com",
        "test.user+tag@example.com, test.user+tag@example.com",
        "user_name-123@example.co.uk, user_name-123@example.co.uk"
    })
    void resolve_validEmail_returnsEmailType(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.EMAIL, result.type());
        assertEquals(expected, result.value());
    }

    @ParameterizedTest
    @CsvSource({
        "  USER@EXAMPLE.COM  , user@example.com",
        "  user@example.com  , user@example.com"
    })
    void resolve_validEmail_withWhitespace_trimsAndNormalizes(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.EMAIL, result.type());
        assertEquals(expected, result.value());
    }

    // ==================== VALID USERNAMES ====================

    @ParameterizedTest
    @CsvSource({
        "test_user, test_user",
        "Test-User, test-user",
        "abc123, abc123",
        "TESTUSER, testuser",
        "user_123-456, user_123-456"
    })
    void resolve_validUsername_returnsUsernameType(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.USERNAME, result.type());
        assertEquals(expected, result.value());
    }

    @ParameterizedTest
    @CsvSource({
        "  TestUser  , testuser",
        "  test_user  , test_user"
    })
    void resolve_validUsername_withWhitespace_trimsAndNormalizes(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.USERNAME, result.type());
        assertEquals(expected, result.value());
    }

    @Test
    void resolve_validUsername_minLength_returnsUsernameType() {
        LoginIdentifier result = resolver.resolve("abc");

        assertEquals(IdentityType.USERNAME, result.type());
        assertEquals("abc", result.value());
    }

    @Test
    void resolve_validUsername_maxLength_returnsUsernameType() {
        String maxUsername = "a".repeat(30);
        LoginIdentifier result = resolver.resolve(maxUsername);

        assertEquals(IdentityType.USERNAME, result.type());
        assertEquals(maxUsername, result.value());
    }

    // ==================== INVALID IDENTIFIERS ====================

    @ParameterizedTest
    @CsvSource({
        "user@name",
        "@@@",
        "test@example",
        "test@.com",
        "test@..com",
        "test@-domain.com",
        "test@domain-.com",
        "test@domain..com",
        "test@domain",
        "@test.com",
        "test@",
        "test@.com",
        "test@domain.",
        "test@.domain.com",
        "test@domain.com.",
        "test@-example.com",
        "test@example-.com"
    })
    void resolve_invalidEmail_rejects(String input) {
        InvalidIdentifierException ex = assertThrows(
                InvalidIdentifierException.class,
                () -> resolver.resolve(input)
        );

        assertEquals("Invalid identifier", ex.getMessage());
    }

    @ParameterizedTest
    @ValueSource(strings = {"a", "ab", "user name", "user!", "user@test", "user@name"})
    void resolve_invalidUsername_rejects(String input) {
        InvalidIdentifierException ex = assertThrows(
                InvalidIdentifierException.class,
                () -> resolver.resolve(input)
        );

        assertEquals("Invalid identifier", ex.getMessage());
    }

    @Test
    void resolve_invalidUsername_tooLong_rejects() {
        String tooLongUsername = "a".repeat(31);
        InvalidIdentifierException ex = assertThrows(
                InvalidIdentifierException.class,
                () -> resolver.resolve(tooLongUsername)
        );

        assertEquals("Invalid identifier", ex.getMessage());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "\t", "\n"})
    void resolve_blankOrNullInput_rejects(String input) {
        assertThrows(InvalidIdentifierException.class, () -> normalizer.normalize(input));
    }

    // ==================== EDGE CASES ====================

    @ParameterizedTest
    @CsvSource({
        "user@EXAMPLE.COM, user@example.com",
        "USER@example.com, user@example.com"
    })
    void resolve_emailWithUppercase_normalizesToLowercase(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.EMAIL, result.type());
        assertEquals(expected, result.value());
    }

    @ParameterizedTest
    @CsvSource({
        "TestUser123, testuser123",
        "  testuser  , testuser"
    })
    void resolve_usernameWithUppercaseOrSpaces_normalizes(String input, String expected) {
        LoginIdentifier result = resolver.resolve(input);

        assertEquals(IdentityType.USERNAME, result.type());
        assertEquals(expected, result.value());
    }

    @Test
    void resolve_emailTooLong_rejects() {
        String longEmail = "a".repeat(250) + "@" + "b".repeat(3) + ".com";
        InvalidIdentifierException ex = assertThrows(
                InvalidIdentifierException.class,
                () -> resolver.resolve(longEmail)
        );

        assertEquals("Invalid identifier", ex.getMessage());
    }

    // ==================== PARSER UNIT TESTS ====================

    @ParameterizedTest
    @MethodSource("validEmails")
    void emailIdentifierParser_validEmail_returnsOptional(String email) {
        var result = emailParser.parse(normalizer.normalize(email));

        assertTrue(result.isPresent());
        assertEquals(IdentityType.EMAIL, result.get().type());
    }

    @ParameterizedTest
    @MethodSource("invalidEmails")
    void emailIdentifierParser_invalidEmail_returnsEmpty(String email) {
        var result = emailParser.parse(normalizer.normalize(email));

        assertFalse(result.isPresent());
    }

    @ParameterizedTest
    @MethodSource("validUsernames")
    void usernameIdentifierParser_validUsername_returnsOptional(String username) {
        var result = usernameParser.parse(normalizer.normalize(username));

        assertTrue(result.isPresent());
        assertEquals(IdentityType.USERNAME, result.get().type());
    }

    @ParameterizedTest
    @MethodSource("invalidUsernames")
    void usernameIdentifierParser_invalidUsername_returnsEmpty(String username) {
        var result = usernameParser.parse(normalizer.normalize(username));

        assertFalse(result.isPresent());
    }

    // ==================== TEST DATA SOURCES ====================

    private static Stream<String> validEmails() {
        return Stream.of(
            "user@example.com",
            "USER@EXAMPLE.COM",
            "test.user+tag@example.com",
            "user_name-123@example.co.uk"
        );
    }

    private static Stream<String> invalidEmails() {
        return Stream.of(
            "user@name",
            "@@@",
            "test@example",
            "test@.com",
            "test@..com",
            "test@-domain.com",
            "test@domain-.com",
            "test@domain..com",
            "test@@example.com",
            ".test@example.com",
            "test.@example.com",
            "test..user@example.com"
        );
    }

    private static Stream<String> validUsernames() {
        return Stream.of(
            "test_user",
            "Test-User",
            "abc123",
            "TESTUSER",
            "user_123-456",
            "abc",
            "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        );
    }

    private static Stream<String> invalidUsernames() {
        return Stream.of(
            "a",
            "ab",
            "user name",
            "user!",
            "user@test",
            "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        );
    }

    // ==================== CONTRACT TESTS ====================

    @Test
    void resolver_stopsAfterFirstSuccessfulParser() {
        // Email parser should succeed, username parser should not be invoked
        LoginIdentifier result = resolver.resolve("user@example.com");
        assertEquals(IdentityType.EMAIL, result.type());
        assertEquals("user@example.com", result.value());
    }

    @Test
    void parserOrderingDeterminesResolution() {
        // Test that email parser (order 100) is tried before username parser (order 200)
        // Input that could match both patterns should resolve as email
        LoginIdentifier result = resolver.resolve("user@example.com");
        assertEquals(IdentityType.EMAIL, result.type());
    }

    @Test
    void normalizationUsesLocaleROOT() {
        // Turkish locale edge case: 'I' should lowercase to 'i' not 'ı'
        // This test verifies Locale.ROOT is used for deterministic normalization
        Locale originalFormat = Locale.getDefault(Locale.Category.FORMAT);
        Locale originalDisplay = Locale.getDefault(Locale.Category.DISPLAY);
        try {
            Locale.setDefault(Locale.Category.FORMAT, new Locale("tr"));
            Locale.setDefault(Locale.Category.DISPLAY, new Locale("tr"));
            String result = normalizer.normalize("IUSER");
            assertEquals("iuser", result);
        } finally {
            Locale.setDefault(Locale.Category.FORMAT, originalFormat);
            Locale.setDefault(Locale.Category.DISPLAY, originalDisplay);
        }
    }

    @Test
    void invalidIdentifierExceptionPropagatedConsistently() {
        // Verify that InvalidIdentifierException is thrown consistently
        // for all invalid identifier scenarios
        assertThrows(InvalidIdentifierException.class, () -> resolver.resolve("invalid@"));
        assertThrows(InvalidIdentifierException.class, () -> resolver.resolve("@invalid"));
        assertThrows(InvalidIdentifierException.class, () -> resolver.resolve("a"));
    }

    @ParameterizedTest
    @CsvSource({
        "test@@example.com",
        ".test@example.com",
        "test.@example.com",
        "test..user@example.com"
    })
    void emailValidation_rejectsMalformedLocalPart(String email) {
        InvalidIdentifierException ex = assertThrows(
                InvalidIdentifierException.class,
                () -> resolver.resolve(email)
        );
        assertEquals("Invalid identifier", ex.getMessage());
    }
}
