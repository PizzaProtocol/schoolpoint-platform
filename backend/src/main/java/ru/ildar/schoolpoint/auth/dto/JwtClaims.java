package ru.ildar.schoolpoint.auth.dto;

import io.jsonwebtoken.Claims;

import java.util.Date;
import java.util.Objects;


/**
 * Minimal strongly-typed view of a SchoolPoint JWT.
 *
 * <p><b>Identity semantics:</b> the canonical principal identity is
 * {@link #userId()}, derived from the JWT {@code sub} (subject) claim.
 *
 * <ul>
 *   <li>{@link #userId()} - immutable internal user id (canonical).</li>
 *   <li>{@link #tokenVersion()} - for token invalidation on credential changes.</li>
 *   <li>{@link #expiration()}, {@link #issuedAt()} - standard JWT timing claims.</li>
 * </ul>
 *
 * <p>All user data (role, email, username) is loaded from database on each request
 * to prevent stale claims and misleading token semantics.
 */
public record JwtClaims(
        Long userId,
        Long tokenVersion,
        Date expiration,
        Date issuedAt
) {

    public static JwtClaims fromClaims(Claims claims) {
        Objects.requireNonNull(claims, "claims must not be null");
        return new JwtClaims(
                parseUserIdSubject(claims.getSubject()),
                parseTokenVersion(claims),
                claims.getExpiration(),
                claims.getIssuedAt()
        );
    }

    private static Long parseUserIdSubject(String subject) {
        if (subject == null || subject.isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(subject);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /**
     * Parses tokenVersion from JWT claims.
     *
     * <p>Handles Integer, Long, and String types to support different
     * JWT serializers. Returns null for malformed or out-of-range values.
     *
     * @param claims the JWT claims
     * @return parsed tokenVersion as Long, or {@code null} if malformed
     */
    private static Long parseTokenVersion(Claims claims) {
        Objects.requireNonNull(claims, "claims must not be null");

        Object rawValue = claims.get(JwtClaimNames.TOKEN_VERSION);
        if (rawValue == null) {
            return null;
        }

        if (rawValue instanceof Integer) {
            Integer value = (Integer) rawValue;
            return value >= 0 ? value.longValue() : null;
        }

        if (rawValue instanceof Long) {
            Long value = (Long) rawValue;
            return value >= 0 ? value : null;
        }

        if (rawValue instanceof String) {
            try {
                return Long.parseLong((String) rawValue);
            } catch (NumberFormatException e) {
                return null;
            }
        }

        // Unknown or unsupported type - fail closed
        return null;
    }
}
