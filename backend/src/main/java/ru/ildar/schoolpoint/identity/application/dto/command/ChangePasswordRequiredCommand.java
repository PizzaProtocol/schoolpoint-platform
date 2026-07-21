package ru.ildar.schoolpoint.identity.application.dto.command;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Password change command for mandatory password change flow.
 *
 * <p>Used when user has mustChangePassword=true and has already been authenticated.
 * Unlike {@link ChangePasswordCommand}, this does NOT require currentPassword
 * because the user has already proven their identity through authentication.
 */
public record ChangePasswordRequiredCommand(
    @NotBlank
    @Size(min = 8, max = 100)
    String newPassword
) {}
