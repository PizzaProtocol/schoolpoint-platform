package ru.ildar.schoolpoint.admin.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record BulkPasswordResetRequest(
        @NotNull(message = "mode is required")
        PasswordCreationMode mode,

        @NotEmpty(message = "userIds list must not be empty")
        List<Long> userIds,

        String newPassword
) {
}
