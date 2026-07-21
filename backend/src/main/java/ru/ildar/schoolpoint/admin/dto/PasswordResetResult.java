package ru.ildar.schoolpoint.admin.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PasswordResetResult(
        Long userId,
        String username,
        String temporaryPassword,
        boolean success,
        String error
) {
}
