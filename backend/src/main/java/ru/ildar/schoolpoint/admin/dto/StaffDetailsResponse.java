package ru.ildar.schoolpoint.admin.dto;

import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;

public record StaffDetailsResponse(
    Long id,
    String username,
    String displayName,
    String email,
    RoleCode role,
    UserStatus status,
    boolean passwordChangeRequired,
    Instant passwordChangedAt,
    Instant lastLoginAt
) {
}
