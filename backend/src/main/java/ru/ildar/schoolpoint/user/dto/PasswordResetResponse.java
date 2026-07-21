package ru.ildar.schoolpoint.user.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PasswordResetResponse(
        Long userId,
        String username,
        boolean passwordChangeRequired,
        String temporaryPassword
) {
}
