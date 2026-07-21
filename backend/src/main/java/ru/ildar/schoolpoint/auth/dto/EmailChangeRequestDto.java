package ru.ildar.schoolpoint.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmailChangeRequestDto(
        @NotBlank(message = "New email is required")
        @Email(message = "Invalid email format")
        @Size(max = 255, message = "Email must be less than 255 characters")
        String newEmail,

        @NotBlank(message = "Current password is required")
        @Size(max = 255, message = "Password is too long")
        String currentPassword
) {}