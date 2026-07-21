package ru.ildar.schoolpoint.identity.application.dto.command;

import jakarta.validation.constraints.NotBlank;

/**
 * Email verification command.
 */
public record VerifyEmailCommand(
    @NotBlank
    String token
) {}
