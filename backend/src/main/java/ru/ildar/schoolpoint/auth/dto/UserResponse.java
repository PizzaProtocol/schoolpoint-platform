package ru.ildar.schoolpoint.auth.dto;

import ru.ildar.schoolpoint.user.entity.Gender;

public record UserResponse(
    Long id,
    String email,
    String username,
    String role,
    String name,
    Gender gender,
    String avatarUrl
) {
}
