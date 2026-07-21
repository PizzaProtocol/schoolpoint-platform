package ru.ildar.schoolpoint.auth.dto;

import ru.ildar.schoolpoint.user.entity.Gender;

import java.util.Set;

public record CurrentUserResponse(
    Long id,
    String email,
    String username,
    String name,
    Gender gender,
    String avatarUrl,
    Set<String> roles,
    String primaryWorkspace,
    Set<String> permissions,
    Set<String> availableWorkspaces
) {
}
