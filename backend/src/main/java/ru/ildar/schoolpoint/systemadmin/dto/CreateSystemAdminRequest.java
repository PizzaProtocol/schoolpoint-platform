package ru.ildar.schoolpoint.systemadmin.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateSystemAdminRequest(
    @NotBlank String username,
    @NotBlank String email,
    @NotBlank String displayName,
    boolean showTemporaryPassword
) {
}
