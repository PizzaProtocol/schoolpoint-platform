package ru.ildar.schoolpoint.user.entity;

/**
 * Domain specification for user creation.
 *
 * <p>This record encapsulates all data required for UserFactory to create a UserEntity.
 * It serves as a clean boundary between the application layer (CreateUserCommand) and
 * the domain layer, preventing architectural violations where domain would depend
 * on application DTOs.
 *
 * <p>This is a pure data structure with no behavior.
 */
public record UserCreationSpec(
    String username,
    String email,
    String passwordHash,
    String displayName,
    Gender gender,
    String avatarUrl
) {
    public UserCreationSpec {
        // No validation here - policies determine validity based on business context
    }
}
