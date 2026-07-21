package ru.ildar.schoolpoint.auth.dto;

/**
 * Canonical JWT claim name constants for the SchoolPoint authentication system.
 */
public final class JwtClaimNames {

    // Used for server-side token invalidation.
    public static final String TOKEN_VERSION = "tokenVersion";

    // Informational claims only.
    public static final String EMAIL = "email";
    public static final String USERNAME = "username";

    public static final String ISSUER = "iss";
    public static final String AUDIENCE = "aud";

    // Prevents token-class confusion.
    public static final String TOKEN_TYPE = "type";
    public static final String TOKEN_TYPE_ACCESS = "access";

    private JwtClaimNames() {
    }
}
