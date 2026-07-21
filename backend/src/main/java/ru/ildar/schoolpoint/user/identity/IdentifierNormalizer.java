package ru.ildar.schoolpoint.user.identity;

import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * Centralized identifier normalization service.
 *
 * <p>This is the single source of truth for identifier normalization policy.
 * All parsers consume normalized input from this service, eliminating
 * duplication and ensuring consistent normalization behavior across the system.
 *
 * <p>Normalization rules:
 * <ul>
 *   <li>Trim leading/trailing whitespace</li>
 *   <li>Convert to lowercase using {@link Locale#ROOT} to avoid locale-specific
 *       surprises (e.g., Turkish dotless-i mapping)</li>
 * </ul>
 *
 * <p><b>Contract:</b> The {@link LoginIdentifierResolver} guarantees that all
 * parsers receive normalized input. Parsers are internal-only components and
 * should not perform their own normalization - they expect pre-normalized input.
 */
@Component
public class IdentifierNormalizer {

    /**
     * Normalizes an identifier string according to system policy.
     *
     * @param raw the raw identifier input
     * @return normalized identifier (trimmed, lowercased)
     * @throws InvalidIdentifierException if input is null or blank after trimming
     */
    public String normalize(String raw) {
        if (raw == null) {
            throw new InvalidIdentifierException("Identifier must not be null");
        }

        String trimmed = raw.trim();

        if (trimmed.isEmpty()) {
            throw new InvalidIdentifierException("Identifier must not be blank");
        }

        return trimmed.toLowerCase(Locale.ROOT);
    }
}
