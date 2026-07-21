package ru.ildar.schoolpoint.identity.application.dto.command;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Password reset request command.
 */
public record PasswordResetRequestCommand(
    @NotBlank @Email
    String email
) {}
