package ru.ildar.schoolpoint.auth.model;

/**
 * Minimal actor identity for password-change operations.
 *
 * <p>Deliberately limited to {@code userId} and {@code username} — password
 * operations do not need display name or roles. May be {@code null} for
 * system-driven operations (e.g. expiration marking during login, bootstrap).
 *
 * @param userId   the acting user id, or {@code null} for system operations
 * @param username the acting username, or {@code null} for system operations
 */
public record PasswordChangeActor(
        Long userId,
        String username
) {
}
