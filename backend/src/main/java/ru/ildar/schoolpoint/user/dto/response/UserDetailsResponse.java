package ru.ildar.schoolpoint.user.dto.response;

import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;

public record UserDetailsResponse(
    Long id,
    String email,
    String displayName,
    String username,
    RoleCode role,
    UserStatus status,
    boolean emailVerified,
    Instant emailVerifiedAt,
    boolean mustChangePassword,
    Instant createdAt,
    Instant updatedAt,
    Instant lastLoginAt,
    String firstName,
    String lastName
) {
}
