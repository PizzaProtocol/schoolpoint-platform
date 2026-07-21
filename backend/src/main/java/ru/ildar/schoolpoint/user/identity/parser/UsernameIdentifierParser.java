package ru.ildar.schoolpoint.user.identity.parser;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.identity.IdentityType;
import ru.ildar.schoolpoint.user.identity.LoginIdentifier;

import java.util.Optional;

/**
 * Strict username identifier parser.
 *
 * <p>Parses and validates usernames according to the charset and length contract.
 * Returns empty Optional if the input is not a valid username format.
 *
 * <p>Validation rules:
 * <ul>
 *   <li>Length 3-30 characters</li>
 *   <li>Charset: letters, digits, underscore, hyphen</li>
 *   <li>Explicitly forbids {@code @} to avoid ambiguity with email identifiers</li>
 * </ul>
 *
 * <p>This parser does NOT throw exceptions for invalid input - it returns
 * an empty Optional to support deterministic parsing flows without
 * exception-driven control flow.
 *
 * <p>Ordered with lower precedence than email parser to ensure email parsing
 * is attempted first in the resolution chain.
 */
@Component
@Order(200)
public class UsernameIdentifierParser implements IdentifierParser {

    private static final int USERNAME_MIN_LENGTH = 3;
    private static final int USERNAME_MAX_LENGTH = 30;

    /**
     * Attempt to parse the input as a username.
     *
     * @param input normalized identifier string (caller ensures trimming and lowercasing)
     * @return Optional containing LoginIdentifier if valid username, empty otherwise
     */
    @Override
    public Optional<LoginIdentifier> parse(String input) {
        if (input == null || input.isEmpty()) {
            return Optional.empty();
        }

        if (input.length() < USERNAME_MIN_LENGTH || input.length() > USERNAME_MAX_LENGTH) {
            return Optional.empty();
        }

        // Validate charset and explicitly forbid '@'
        if (!isValidUsername(input)) {
            return Optional.empty();
        }

        return Optional.of(new LoginIdentifier(IdentityType.USERNAME, input));
    }

    /**
     * Validates username according to charset rules.
     */
    private boolean isValidUsername(String username) {
        for (char c : username.toCharArray()) {
            if (!isUsernameChar(c)) {
                return false;
            }
        }
        return true;
    }

    private boolean isUsernameChar(char c) {
        return Character.isLetterOrDigit(c) || c == '_' || c == '-';
    }
}
