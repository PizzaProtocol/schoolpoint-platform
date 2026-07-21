package ru.ildar.schoolpoint.user.identity;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Stateless normalization and format validation for user identity fields.
 *
 * <p>Normalization rules:
 * <ul>
 *   <li>All case folding uses {@link Locale#ROOT} to avoid locale-specific
 *       surprises (e.g. Turkish dotless-i mapping).</li>
 *   <li>Whitespace is trimmed before any other processing.</li>
 *   <li>Username charset is restricted and explicitly forbids {@code '@'} to
 *       avoid ambiguity with email identifiers.</li>
 *   <li>Email format validation is intentionally simple but RFC-pragmatic:
 *       single {@code '@'} separating non-empty local-part and domain with
 *       at least one dot in the domain.</li>
 * </ul>
 *
 * <p>This class only handles syntactic normalization and validation. Identifier
 * classification for the authentication flow lives in
 * {@link LoginIdentifierResolver}.
 */
public final class UserIdentityNormalizer {

    /** Username charset: letters, digits, underscore, hyphen; length 3-30. */
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{3,30}$");

    /** Pragmatic email regex (production-safe; not full RFC 5322). */
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9+_.\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");

    public static final int USERNAME_MIN_LENGTH = 3;
    public static final int USERNAME_MAX_LENGTH = 30;
    public static final int EMAIL_MAX_LENGTH = 254;

    private UserIdentityNormalizer() {
        // utility class
    }

    /**
     * Normalize a username for storage and comparison.
     *
     * <p>Returns {@code null} if the input is {@code null} or blank to support
     * optional identity resolution. Callers that require a username must
     * validate presence themselves.
     *
     * @throws IllegalArgumentException if the input is non-blank but violates the
     *         username charset/length contract.
     */
    public static String normalizeUsername(String username) {
        if (username == null || username.isBlank()) {
            return null;
        }

        String normalized = username.trim().toLowerCase(Locale.ROOT);

        if (normalized.indexOf('@') >= 0) {
            throw new IllegalArgumentException("Username must not contain '@'");
        }
        if (!USERNAME_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException(
                "Username must be " + USERNAME_MIN_LENGTH + "-" + USERNAME_MAX_LENGTH
                    + " characters and contain only letters, digits, underscore or hyphen");
        }
        return normalized;
    }

    /**
     * Normalize an email for storage and comparison.
     *
     * <p>Returns {@code null} if the input is {@code null} or blank to support
     * optional email on child accounts. Callers that require an email must
     * validate presence themselves.
     *
     * @throws IllegalArgumentException if the input is non-blank but malformed
     *         or exceeds {@link #EMAIL_MAX_LENGTH}.
     */
    public static String normalizeEmail(String email) {
        if (email == null) {
            return null;
        }
        String trimmed = email.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        String normalized = trimmed.toLowerCase(Locale.ROOT);
        if (normalized.length() > EMAIL_MAX_LENGTH) {
            throw new IllegalArgumentException("Email exceeds maximum length");
        }
        if (!EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Invalid email format");
        }
        return normalized;
    }

    /**
     * Normalize a display name for storage.
     *
     * <p>Returns {@code null} if the input is {@code null} or blank.
     * Trims leading/trailing whitespace; no case-folding or charset
     * restrictions.
     */
    public static String normalizeDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            return null;
        }
        return displayName.trim();
    }

    /** Returns true if {@code value} matches the username contract. */
    public static boolean isValidUsername(String value) {
        return value != null && USERNAME_PATTERN.matcher(value).matches();
    }

    /** Returns true if {@code value} matches the email contract. */
    public static boolean isValidEmail(String value) {
        return value != null
                && value.length() <= EMAIL_MAX_LENGTH
                && EMAIL_PATTERN.matcher(value).matches();
    }
}
