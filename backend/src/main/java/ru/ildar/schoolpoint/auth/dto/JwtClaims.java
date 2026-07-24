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
        Long tenantId,
        Date expiration,
        Date issuedAt
) {

    public static JwtClaims fromClaims(Claims claims) {
        Objects.requireNonNull(claims, "claims must not be null");
        return new JwtClaims(
                parseUserIdSubject(claims.getSubject()),
                parseTokenVersion(claims),
                parseTenantId(claims),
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
     * Parses tenantId from JWT claims.
     *
     * <p>Handles Integer, Long, and String types to support different
     * JWT serializers. Returns null for missing or malformed values.
     *
     * @param claims the JWT claims
     * @return parsed tenantId as Long, or {@code null} if absent or malformed
     */
    private static Long parseTenantId(Claims claims) {
        return parseLongClaim(claims, JwtClaimNames.TENANT_ID, false);
    }

    private static Long parseTokenVersion(Claims claims) {
        return parseLongClaim(claims, JwtClaimNames.TOKEN_VERSION, true);
    }

    private static Long parseLongClaim(Claims claims, String claimName, boolean rejectNegative) {
        if (claims == null) return null;
        Object rawValue = claims.get(claimName);
        if (rawValue == null) return null;

        Long result = null;
        if (rawValue instanceof Integer integerValue) {
            result = integerValue.longValue();
        } else if (rawValue instanceof Long longValue) {
            result = longValue;
        } else if (rawValue instanceof String str) {
            try {
                result = Long.parseLong(str);
            } catch (NumberFormatException e) {
                return null;
            }
        } else {
            return null;
        }

        if (rejectNegative && result < 0) return null;
        return result;
    }
}
