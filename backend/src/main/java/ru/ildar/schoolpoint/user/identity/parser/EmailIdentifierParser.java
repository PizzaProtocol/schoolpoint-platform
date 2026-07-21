package ru.ildar.schoolpoint.user.identity.parser;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.identity.IdentityType;
import ru.ildar.schoolpoint.user.identity.LoginIdentifier;

import java.util.Optional;

/**
 * Strict email identifier parser.
 *
 * <p>Parses and validates email addresses according to pragmatic RFC rules.
 * Returns empty Optional if the input is not a valid email format.
 *
 * <p>Validation rules:
 * <ul>
 *   <li>Single {@code @} separating non-empty local-part and domain</li>
 *   <li>Domain must contain at least one dot</li>
 *   <li>TLD must be at least 2 characters</li>
 *   <li>Maximum length 254 characters</li>
 *   <li>No empty labels (consecutive dots)</li>
 *   <li>Domain labels cannot start or end with hyphen</li>
 *   <li>Local-part allows alphanumeric, plus, underscore, dot, hyphen</li>
 * </ul>
 *
 * <p>This parser does NOT throw exceptions for invalid input - it returns
 * an empty Optional to support deterministic parsing flows without
 * exception-driven control flow.
 *
 * <p>Ordered with highest precedence to ensure email parsing is attempted
 * before username parsing in the resolution chain.
 */
@Component
@Order(100)
public class EmailIdentifierParser implements IdentifierParser {

    private static final int EMAIL_MAX_LENGTH = 254;
    private static final int MIN_TLD_LENGTH = 2;

    /**
     * Attempt to parse the input as an email address.
     *
     * @param input normalized identifier string (caller ensures trimming and lowercasing)
     * @return Optional containing LoginIdentifier if valid email, empty otherwise
     */
    @Override
    public Optional<LoginIdentifier> parse(String input) {
        if (input == null || input.isEmpty()) {
            return Optional.empty();
        }

        if (input.length() > EMAIL_MAX_LENGTH) {
            return Optional.empty();
        }

        // Validate exactly one '@' symbol
        int atIndex = input.indexOf('@');
        int lastAtIndex = input.lastIndexOf('@');
        
        if (atIndex != lastAtIndex) {
            // Multiple @ symbols found
            return Optional.empty();
        }
        
        if (atIndex <= 0 || atIndex == input.length() - 1) {
            // No @, leading @, or trailing @
            return Optional.empty();
        }

        String localPart = input.substring(0, atIndex);
        String domain = input.substring(atIndex + 1);

        if (!isValidLocalPart(localPart) || !isValidDomain(domain)) {
            return Optional.empty();
        }

        return Optional.of(new LoginIdentifier(IdentityType.EMAIL, input));
    }

    /**
     * Validates local-part according to pragmatic rules.
     */
    private boolean isValidLocalPart(String localPart) {
        if (localPart.isEmpty()) {
            return false;
        }

        // Reject leading dot
        if (localPart.charAt(0) == '.') {
            return false;
        }

        // Reject trailing dot
        if (localPart.charAt(localPart.length() - 1) == '.') {
            return false;
        }

        // Reject consecutive dots
        if (localPart.contains("..")) {
            return false;
        }

        // Allow alphanumeric, plus, underscore, dot, hyphen
        for (char c : localPart.toCharArray()) {
            if (!isLocalPartChar(c)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Validates domain according to pragmatic rules.
     */
    private boolean isValidDomain(String domain) {
        if (domain.isEmpty()) {
            return false;
        }

        // Must contain at least one dot
        int dotIndex = domain.lastIndexOf('.');
        if (dotIndex <= 0 || dotIndex == domain.length() - 1) {
            return false;
        }

        // Validate TLD length
        String tld = domain.substring(dotIndex + 1);
        if (tld.length() < MIN_TLD_LENGTH) {
            return false;
        }

        // Split domain into labels and validate each
        String[] labels = domain.split("\\.");
        for (String label : labels) {
            if (!isValidDomainLabel(label)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Validates a single domain label.
     */
    private boolean isValidDomainLabel(String label) {
        if (label.isEmpty()) {
            return false;
        }

        // Labels cannot start or end with hyphen
        if (label.charAt(0) == '-' || label.charAt(label.length() - 1) == '-') {
            return false;
        }

        // Allow alphanumeric and hyphen
        for (char c : label.toCharArray()) {
            if (!isDomainLabelChar(c)) {
                return false;
            }
        }

        return true;
    }

    private boolean isLocalPartChar(char c) {
        return Character.isLetterOrDigit(c) || c == '+' || c == '_' || c == '.' || c == '-';
    }

    private boolean isDomainLabelChar(char c) {
        return Character.isLetterOrDigit(c) || c == '-';
    }
}
