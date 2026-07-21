package ru.ildar.schoolpoint.user.identity;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.identity.parser.IdentifierParser;

import java.util.List;

/**
 * Resolves a raw login identifier supplied by the client into a normalized,
 * format-validated and explicitly typed {@link LoginIdentifier}.
 *
 * <p>This is the single source of truth for:
 * <ul>
 *   <li>identifier normalization (trim + lowercase with {@link java.util.Locale#ROOT})</li>
 *   <li>identifier classification ({@link IdentityType})</li>
 *   <li>format validation (via strict parsers)</li>
 * </ul>
 *
 * <p>Resolution flow is deterministic and parser-based:
 * <ol>
 *   <li>Normalize input via {@link IdentifierNormalizer}</li>
 *   <li>Iterate through ordered parser chain</li>
 *   <li>First parser to succeed determines the identifier type</li>
 *   <li>If all parsers fail, reject identifier</li>
 * </ol>
 *
 * <p>Classification happens ONLY after successful parsing - invalid identifiers
 * are never classified as a specific type. This eliminates the fragile heuristic
 * approach of checking for {@code @} before validation.
 *
 * <p>This resolver follows the Open/Closed Principle: new identifier types can
 * be added by implementing {@link IdentifierParser} without modifying this class.
 * Parser ordering is controlled via Spring's {@code @Order} annotation.
 *
 * <p>Phone-based identifiers are intentionally not auto-classified yet. The
 * {@link IdentityType#FUTURE_PHONE} branch is reserved for a future explicit
 * resolution path (e.g. dedicated phone login endpoint).
 */
@Component
public class LoginIdentifierResolver {

    private final IdentifierNormalizer identifierNormalizer;
    private final List<IdentifierParser> parsers;

    public LoginIdentifierResolver(IdentifierNormalizer identifierNormalizer,
                                   List<IdentifierParser> parsers) {
        this.identifierNormalizer = identifierNormalizer;
        this.parsers = parsers;
    }

    /**
     * Resolves a raw identifier using strict parser-based classification.
     *
     * @param rawIdentifier the raw identifier from the client
     * @return a normalized, validated, and classified LoginIdentifier
     * @throws InvalidIdentifierException if the identifier is blank or cannot be
     *         parsed by any registered parser
     */
    public LoginIdentifier resolve(String rawIdentifier) {
        String normalized = identifierNormalizer.normalize(rawIdentifier);

        for (IdentifierParser parser : parsers) {
            var result = parser.parse(normalized);
            if (result.isPresent()) {
                return result.get();
            }
        }

        throw new InvalidIdentifierException("Invalid identifier");
    }
}
