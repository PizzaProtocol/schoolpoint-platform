package ru.ildar.schoolpoint.user.identity;

/**
 * Infrastructure-level exception for invalid identifier parsing.
 *
 * <p>This exception is thrown when an identifier cannot be parsed by any
 * registered parser in the resolution chain. It represents a failure at the
 * identifier parsing/validation layer, not an authentication failure.
 *
 * <p>This exception is intentionally infrastructure-specific:
 * <ul>
 *   <li>No HTTP semantics</li>
 *   <li>No authentication semantics</li>
 *   <li>No transport layer wording</li>
 * </ul>
 *
 * <p>Mapping to domain/transport exceptions (e.g., {@code UnauthorizedException})
 * is the responsibility of the service layer that uses the resolver.
 */
public class InvalidIdentifierException extends RuntimeException {

    public InvalidIdentifierException(String message) {
        super(message);
    }

    public InvalidIdentifierException(String message, Throwable cause) {
        super(message, cause);
    }
}
