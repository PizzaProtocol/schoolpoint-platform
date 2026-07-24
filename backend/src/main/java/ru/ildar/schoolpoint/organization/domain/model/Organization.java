package ru.ildar.schoolpoint.organization.domain.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.tenant.TenantEntity;

import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Organization aggregate root.
 *
 * <p>CRITICAL: This is a DDD aggregate root with UUID-based identity.
 *
 * <p>Responsibilities:
 * <ul>
 *   <li>Organization information</li>
 *   <li>Organization lifecycle</li>
 *   <li>Tenant isolation boundary</li>
 * </ul>
 *
 * <p>Forbidden responsibilities:
 * <ul>
 *   <li>User identity (belongs to identity context)</li>
 *   <li>Authentication (belongs to identity context)</li>
 *   <li>Membership management (belongs to Membership aggregate)</li>
 * </ul>
 *
 * <p>Design principles:
 * <ul>
 *   <li>UUID-based identifiers (distributed-system friendly)</li>
 *   <li>Optimistic locking (@Version)</li>
 *   <li>Domain methods instead of setters</li>
 *   <li>Aggregate identity exists at creation time</li>
 * </ul>
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "organizations")
public class Organization {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 500)
    private String description;

    @Column(length = 500)
    private String address;

    @Column(name = "is_default", nullable = false)
    private boolean isDefault = false;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "created_by_id")
    private Long createdById;

    /** Immutable audit snapshot — the creator's username at the time of creation. */
    @Column(name = "created_by_username", length = 30)
    private String createdByUsername;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id")
    private TenantEntity tenant;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private Organization parent;

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    /**
     * Creates a new Organization aggregate.
     *
     * <p>The UUID identity is generated immediately in the domain,
     * not deferred to the database.
     *
     * @param name             organization name (required, must not be blank)
     * @param createdById      ID of the creating user (required)
     * @param createdByUsername username of the creating user (immutable audit snapshot)
     * @param tenant           the owning tenant (required)
     * @param createdAt        creation timestamp (provided from outside, e.g. a {@link java.time.Clock})
     */
    public Organization(String name, Long createdById, String createdByUsername,
                        TenantEntity tenant, LocalDateTime createdAt) {
        this.id = UUID.randomUUID();
        rename(name);
        this.createdById = Objects.requireNonNull(createdById, "createdById must not be null");
        this.createdByUsername = createdByUsername;
        this.tenant = Objects.requireNonNull(tenant, "tenant must not be null");
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt must not be null");
    }

    // -----------------------------------------------------------------------
    // Domain methods
    // -----------------------------------------------------------------------

    public void rename(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("name must not be null or blank");
        }
        this.name = name;
    }

    public void changeDescription(String description) {
        this.description = description;
    }

    public void changeAddress(String address) {
        this.address = address;
    }

    public void changeParent(Organization parent) {
        this.parent = parent;
    }

    public void assignTenant(TenantEntity tenant) {
        this.tenant = Objects.requireNonNull(tenant, "tenant must not be null");
    }

    /**
     * Marks this organization as the default for its tenant.
     *
     * <p>This method only sets the flag on this aggregate. Ensuring that
     * only one organization is marked as default per tenant is the
     * responsibility of the domain service or application layer.
     */
    public void markAsDefault() {
        this.isDefault = true;
    }
}
