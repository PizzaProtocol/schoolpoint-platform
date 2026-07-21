package ru.ildar.schoolpoint.authorization.permission.dto;

/**
 * Permission catalog entry exposed by {@code GET /api/v1/permissions}.
 *
 * <p>All text fields are localized to the current language.
 * The {@code code} field is the stable technical identifier used for
 * authorization checks — it never changes.
 */
public record PermissionResponse(
        Long id,
        String code,
        /** Localized permission name (Глагол + объект format). */
        String displayName,
        /** One-line summary for lists and tables. */
        String shortDescription,
        /** Detailed description for cards, tooltips, and side panels. */
        String longDescription,
        /** Logical category (e.g. USERS, SECURITY, CURRICULUM). */
        String category,
        /** Bounded context the permission belongs to (e.g. ASSESSMENT, ORGANIZATION). */
        String domain,
        boolean assignable,
        boolean active,
        /** True if this permission is deprecated and should not be assigned to new roles. */
        boolean deprecated,
        /** Natural key of the replacement permission. Null for active permissions. */
        String replacementPermissionCode
) {
}
