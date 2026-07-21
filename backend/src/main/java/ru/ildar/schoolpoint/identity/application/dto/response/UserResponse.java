package ru.ildar.schoolpoint.identity.application.dto.response;

import ru.ildar.schoolpoint.user.entity.Gender;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.util.Set;

public record UserResponse(
    Long id,
    String username,
    String displayName,
    String email,
    UserStatus status,
    boolean emailVerified,
    String avatarUrl,
    boolean mustChangePassword,
    Gender gender,
    java.time.Instant createdAt,
    String role,
    Set<String> permissions
) {}
