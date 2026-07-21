package ru.ildar.schoolpoint.auth.dto;

import jakarta.validation.constraints.NotBlank;

public record ConfirmEmailChangeRequest(
        @NotBlank
        String token
) {
}
