package ru.ildar.schoolpoint.grade.model;

/**
 * Principal representation for grade authorization.
 * 
 * <p>Contains all information needed for authorization decisions:
 * - User ID
 * - Grade role (determined by security layer)
 * 
 * <p>This abstraction allows policies to be pure functions that
 * don't need to resolve roles themselves.
 */
public record GradePrincipal(
    Long userId,
    GradeRole role
) {
    public GradePrincipal {
        if (userId == null) {
            throw new IllegalArgumentException("userId cannot be null");
        }
        if (role == null) {
            throw new IllegalArgumentException("role cannot be null");
        }
    }
}
