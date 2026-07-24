package ru.ildar.schoolpoint.tenant;

/**
 * Lifecycle status of a {@link TenantEntity}.
 *
 * <pre>
 *                     ┌──────────┐
 *                     │  ACTIVE  │
 *                     └────┬─────┘
 *                     ┌────┴─────┐
 *          ┌──────────┤  SUSPENDED├──────────┐
 *          │          └────┬─────┘          │
 *          │           ┌───┴───┐            │
 *          │           │ACTIVE │            │
 *          │           │(react)│            │
 *          │           └───────┘            │
 *          │                         ┌──────┴──────┐
 *          │                         │  ARCHIVED    │
 *          │                         │ (terminal)   │
 *          │                         └─────────────┘
 * </pre>
 *
 * <ul>
 *   <li><b>ACTIVE</b> — Tenant is fully operational. All features,
 *       schools, and users are available.</li>
 *   <li><b>SUSPENDED</b> — Tenant is temporarily disabled (e.g.
 *       license expired, payment overdue, abuse detected).
 *       All API requests return 403. Data is preserved for
 *       reactivation.</li>
 *   <li><b>ARCHIVED</b> — Tenant is permanently disabled. Data
 *       is retained for compliance but no reactivation is possible
 *       via standard flows.</li>
 * </ul>
 *
 * <h3>Future licensing integration</h3>
 * <p>{@link #SUSPENDED} is designed to map directly to the
 * {@code tenant_licenses} table when a license expires, limit is
 * exceeded, or payment fails. The suspension reason can be stored
 * in a separate audit table.
 */
public enum TenantStatus {
    ACTIVE,
    SUSPENDED,
    ARCHIVED
}
