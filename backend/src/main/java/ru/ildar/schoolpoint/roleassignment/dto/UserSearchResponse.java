package ru.ildar.schoolpoint.roleassignment.dto;

/**
 * Lightweight user search result used by the role assignment module.
 *
 * <p>This DTO represents a single user in search results returned by
 * the role assignment user search endpoint. It carries a minimal set
 * of fields sufficient for identifying and selecting a user for role
 * management operations.
 *
 * @param id          the unique identifier of the user
 * @param email       the user's email address (may be null for child accounts)
 * @param displayName the user's display name
 * @param status      the user's current account status, as the
 *                    {@link ru.ildar.schoolpoint.user.entity.UserStatus} enum name
 *                    (e.g. {@code "ACTIVE"}, {@code "BLOCKED"}, {@code "DELETED"})
 */
public record UserSearchResponse(
    Long id,
    String email,
    String displayName,
    String status
) {
}
