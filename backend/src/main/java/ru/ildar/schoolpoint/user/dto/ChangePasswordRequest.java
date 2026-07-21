package ru.ildar.schoolpoint.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
        @NotBlank(message = "Current password must not be blank")
        @Size(min = 8, max = 128, message = "Current password must be between 8 and 128 characters")
        String currentPassword,

        @NotBlank(message = "New password must not be blank")
        @Size(min = 8, max = 128, message = "New password must be between 8 and 128 characters")
        String newPassword
) {
    public ChangePasswordRequest {
        if (currentPassword != null) {
            currentPassword = currentPassword.trim();
        }

        if (newPassword != null) {
            newPassword = newPassword.trim();
        }
    }
}
