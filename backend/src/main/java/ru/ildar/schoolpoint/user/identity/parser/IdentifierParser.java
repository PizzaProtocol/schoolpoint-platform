package ru.ildar.schoolpoint.user.identity.parser;

import ru.ildar.schoolpoint.user.identity.LoginIdentifier;

import java.util.Optional;

/**
 * Interface for identifier parsers.
 *
 * <p>Implementations attempt to parse a normalized identifier string into a
 * typed {@link LoginIdentifier}. Parsers should return an empty Optional if
 * the input does not match their expected format, rather than throwing exceptions.
 *
 * <p>This interface enables:
 * <ul>
 *   <li>Dependency injection of parsers</li>
 *   <li>Composable parser chains</li>
 *   <li>Extensible identifier types without resolver modification</li>
 *   <li>Testable and mockable parser behavior</li>
 * </ul>
 */
public interface IdentifierParser {

    /**
     * Attempt to parse the input as a specific identifier type.
     *
     * @param input normalized identifier string (caller ensures trimming and lowercasing)
     * @return Optional containing LoginIdentifier if parsing succeeds, empty otherwise
     */
    Optional<LoginIdentifier> parse(String input);
}
