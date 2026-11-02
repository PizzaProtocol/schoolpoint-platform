package ru.ildar.schoolpoint.user.infrastructure.projection;

/**
 * Projection for the batch username lookup in {@code UserRepository}.
 */
public interface UsernameProjection {
    Long getId();
    String getUsername();
}
