package ru.ildar.schoolpoint.tenant;

/**
 * Controls the availability of an {@link EducationSystemEntity}
 * for a specific {@link TenantEntity}.
 *
 * <p>This enum is scoped to the {@link TenantEducationSystemEntity} link
 * table and is independent of {@link TenantStatus}.
 *
 * <pre>
 *   ACTIVE    — The education system is available for use by the tenant.
 *               Schools within this tenant may select this system.
 *
 *   SUSPENDED — The education system is temporarily unavailable for
 *               this tenant. Existing schools using this system continue
 *               to function, but no new schools may be assigned to it.
 * </pre>
 *
 * <h3>Why ARCHIVED is absent</h3>
 * <p>An {@code ARCHIVED} state is intentionally omitted here.
 * The lifecycle of the link is governed by the owning entity's status:
 * <ul>
 *   <li>When a {@link TenantEntity} transitions to {@link TenantStatus#ARCHIVED},
 *       all its education system links become irrelevant.</li>
 *   <li>When an {@link EducationSystemEntity} is deactivated at the
 *       platform level, it affects all tenants equally.</li>
 *   <li>The link itself can be physically deleted or cascaded via
 *       the tenant's lifecycle — it does not carry its own terminal
 *       archival state.</li>
 * </ul>
 */
public enum TenantEducationSystemStatus {
    ACTIVE,
    SUSPENDED
}
