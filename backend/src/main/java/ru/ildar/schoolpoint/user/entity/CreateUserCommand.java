package ru.ildar.schoolpoint.user.entity;

import java.util.Objects;

/**
 * Command for creating a new UserEntity.
 *
 * <p>Contains the basic user data required for creation with strict validation.
 * Lifecycle invariants are provided separately via UserCreationPolicy.
 */
public record CreateUserCommand(
        String username,
        String email,
        String passwordHash,
        String displayName,
        Gender gender,
        String avatarUrl
) {
    public CreateUserCommand {
        Objects.requireNonNull(passwordHash, "Password hash must not be null");
        if (passwordHash.isBlank()) {
            throw new IllegalArgumentException("Password hash cannot be blank");
        }
        Objects.requireNonNull(displayName, "Display name must not be null");
        if (displayName.isBlank()) {
            throw new IllegalArgumentException("Display name cannot be blank");
        }
        if (username != null && username.isBlank()) {
            throw new IllegalArgumentException("Username cannot be blank");
        }
        if (email != null && email.isBlank()) {
            throw new IllegalArgumentException("Email cannot be blank");
        }
    }
}
