package ru.ildar.schoolpoint.identity.application.dto.response;

import ru.ildar.schoolpoint.user.entity.Gender;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;
import java.util.List;

/**
 * Canonical authenticated-user representation.
 *
 * <p>This is the single contract returned by both:
 * <ul>
 *   <li>{@code POST /api/v1/auth/login} — nested as {@code user}</li>
 *   <li>{@code GET /api/v1/identity/me} — top-level response</li>
 * </ul>
 *
 * <p>All fields are flat — no nested {@code user} or {@code role} objects.
 * The frontend receives identical data regardless of which endpoint it calls.
 *
 * @param primaryRole      the user's primary (highest-priority / default) role code;
 *                         this role is included in {@link #roles}
 * @param roles            all roles assigned to the user
 * @param defaultWorkspace the workspace slug the user lands in after login
 *                         (e.g. "content", "admin", "teacher")
 * @param permissions      all effective permission codes for the user
 */
public record IdentityResponse(
        Long id,
        String username,
        String displayName,
        String email,
        UserStatus status,
        Gender gender,
        String avatarUrl,
        boolean emailVerified,
        boolean mustChangePassword,
        Instant createdAt,
        String primaryRole,
        List<String> roles,
        String defaultWorkspace,
        List<String> permissions
) {
}
