package ru.ildar.schoolpoint.identity.application.dto.response;

/**
 * Response for {@code POST /api/v1/auth/login}.
 *
 * <p>The {@code user} field is an {@link IdentityResponse} — the same canonical
 * representation returned by {@code GET /api/v1/identity/me}. The frontend can
 * rely on both endpoints producing identical user data.
 */
public record LoginResponse(
        String accessToken,
        String tokenType,
        Long expiresIn,
        IdentityResponse user
) {
}
