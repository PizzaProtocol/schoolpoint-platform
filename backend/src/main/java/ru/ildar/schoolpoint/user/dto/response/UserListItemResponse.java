package ru.ildar.schoolpoint.user.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record UserListItemResponse(
    Long id,
    String email,
    String displayName,
    String username,
    RoleCode role,
    UserStatus status,
    Instant createdAt,
    Instant lastLoginAt,
    boolean passwordChangeRequired,
    String firstName,
    String lastName,
    Instant deletedAt
) {
}
