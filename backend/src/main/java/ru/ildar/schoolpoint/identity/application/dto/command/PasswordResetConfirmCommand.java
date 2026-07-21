package ru.ildar.schoolpoint.identity.application.dto.command;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Password reset confirmation command.
 */
public record PasswordResetConfirmCommand(
    @NotBlank
    String token,
    
    @NotBlank @Size(min = 6, max = 100)
    String newPassword
) {}
