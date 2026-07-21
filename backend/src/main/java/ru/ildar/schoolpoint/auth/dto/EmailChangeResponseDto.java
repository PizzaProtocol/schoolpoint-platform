package ru.ildar.schoolpoint.auth.dto;

import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;

import java.time.Instant;
import java.util.UUID;

public record EmailChangeResponseDto(
        UUID requestId,
        String newEmail,
        String status, // Изменил на String для передачи "NONE", "PENDING" и т.д.
        Instant expiresAt
) {
    public static EmailChangeResponseDto empty() {
        return new EmailChangeResponseDto(
                null,
                null,
                "NONE",
                null
        );
    }
}
