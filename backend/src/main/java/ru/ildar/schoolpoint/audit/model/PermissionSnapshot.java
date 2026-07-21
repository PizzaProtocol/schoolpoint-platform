package ru.ildar.schoolpoint.audit.model;

import java.util.Objects;

/**
 * Immutable snapshot of a permission at a point in time.
 *
 * <p>Used exclusively for audit logging. Captures the full display state
 * of a permission so that the audit record remains historically accurate
 * even if the permission catalog changes later.
 *
 * <p>This is a data carrier — it contains no business logic and makes
 * no assumptions about sorting or ordering. Sorting decisions belong
 * to the code that needs them (see {@link AuditComparators}).
 *
 * <p>Only {@code code} is required. Other fields may be null when the
 * snapshot is constructed from partial data (e.g., a set of permission
 * codes without full entity resolution).
 */
public record PermissionSnapshot(
    Long id,
    String code,
    String name,
    String shortDescription,
    String longDescription,
    boolean deprecated,
    String replacementPermissionCode
) {

    public PermissionSnapshot {
        Objects.requireNonNull(code, "code must not be null");
    }
}
