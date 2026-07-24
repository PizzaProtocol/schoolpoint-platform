package ru.ildar.schoolpoint.auth.model;

import java.util.Collections;
import java.util.List;
import java.util.Objects;

public record CurrentUser(
        Long userId,
        String username,
        boolean mustChangePassword,
        String displayName,
        List<String> roles,
        Long tenantId
) {

    public CurrentUser {
        Objects.requireNonNull(userId, "userId must not be null");
    }

    public CurrentUser(Long userId, String username, boolean mustChangePassword) {
        this(userId, username, mustChangePassword, null, null, null);
    }

    public CurrentUser(Long userId, String username, boolean mustChangePassword,
                        String displayName, List<String> roles) {
        this(userId, username, mustChangePassword, displayName, roles, null);
    }

    public Long id() {
        return userId;
    }

    public List<String> roles() {
        return roles != null ? roles : Collections.emptyList();
    }
}
