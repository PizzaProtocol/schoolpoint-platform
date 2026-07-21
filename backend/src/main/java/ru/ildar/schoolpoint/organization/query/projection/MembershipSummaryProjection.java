package ru.ildar.schoolpoint.organization.query.projection;

import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;

import java.time.Instant;
import java.util.UUID;

/**
 * Projection for membership summary.
 * 
 * <p>CRITICAL: This is a read-side projection, not a domain aggregate.
 * Optimized for query performance - only includes necessary fields.
 * 
 * <p>Benefits:
 * - Smaller payload than full aggregate
 * - Faster queries (select specific columns)
 * - No domain logic (pure data)
 * - Read-optimized
 */
public interface MembershipSummaryProjection {

    UUID getId();

    Long getUserId();

    String getUsername();

    String getDisplayName();

    UUID getOrganizationId();

    String getOrganizationName();

    MembershipRole getRole();

    MembershipStatus getStatus();

    Instant getJoinedAt();

    Instant getRoleChangedAt();

    String getRoleChangedByUsername();

    Instant getStatusChangedAt();

    String getStatusChangedByUsername();
}
