package ru.ildar.schoolpoint.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangeEmailRequest(
        @NotBlank(message = "New email must not be blank")
        @Email(message = "New email must be a valid email address")
        @Size(max = 255, message = "New email must not exceed 255 characters")
        String newEmail
) {
    public ChangeEmailRequest {
        if (newEmail != null) {
            newEmail = newEmail.trim();
        }
    }
}
