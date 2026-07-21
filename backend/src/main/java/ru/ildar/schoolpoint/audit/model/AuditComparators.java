package ru.ildar.schoolpoint.audit.model;

import java.util.Comparator;

/**
 * Shared comparators for audit snapshot models.
 *
 * <p>Sorting logic lives here, not inside the snapshot records.
 * Snapshots are immutable data carriers — they know nothing about
 * how they should be ordered.
 */
public final class AuditComparators {

    private AuditComparators() {
    }

    /**
     * Sorts {@link PermissionSnapshot} by code, with nulls last.
     */
    public static final Comparator<PermissionSnapshot> PERMISSION_BY_CODE =
        Comparator.comparing(PermissionSnapshot::code, Comparator.nullsLast(String::compareTo));
}
