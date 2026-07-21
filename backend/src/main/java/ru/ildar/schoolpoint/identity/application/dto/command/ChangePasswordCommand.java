package ru.ildar.schoolpoint.identity.application.dto.command;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Password change command (authenticated).
 *
 * <p>Used by {@code POST /api/v1/auth/password/change}.
 *
 * <p>Field semantics:
 * <ul>
 *   <li>{@code currentPassword} is REQUIRED for normal authenticated users.
 *       For users with {@code mustChangePassword=true} (e.g. bootstrap admin)
 *       it is OPTIONAL because they have not yet set a known password.</li>
 *   <li>{@code newPassword} is always required. The frontend may also send
 *       {@code password} as an alias (e.g. on the mandatory-change form).</li>
 *   <li>{@code confirmPassword} is intentionally NOT modeled — it is a
 *       client-side check only and must not be transmitted.</li>
 * </ul>
 *
 * <p>The decision to skip the current-password check is made in the service
 * layer based on {@code user.isMustChangePassword()}, not via DTO-level
 * validation, so the validation contract stays explicit.
 */
public record ChangePasswordCommand(
    String currentPassword,

    @JsonAlias("password")
    @NotBlank @Size(min = 6, max = 100)
    String newPassword
) {}
