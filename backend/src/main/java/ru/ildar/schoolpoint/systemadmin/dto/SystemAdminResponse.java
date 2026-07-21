package ru.ildar.schoolpoint.systemadmin.dto;

import java.time.Instant;

public record SystemAdminResponse(
    Long id,
    String username,
    String email,
    String displayName,
    boolean active,
    Instant createdAt
) {
}
