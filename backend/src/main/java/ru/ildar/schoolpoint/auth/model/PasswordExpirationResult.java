package ru.ildar.schoolpoint.auth.model;

/**
 * Immutable outcome of a password-lifetime evaluation.
 *
 * @param status       the evaluated status
 * @param daysRemaining days until expiration, negative when already expired,
 *                      or {@code null} when no expiration applies
 */
public record PasswordExpirationResult(
        PasswordStatus status,
        Long daysRemaining
) {
}
